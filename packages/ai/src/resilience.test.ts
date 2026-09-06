import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ModelRouter } from "./router";
import {
  MockImageProvider,
  MockSpeechProvider,
  MockTranslationProvider,
  MockVideoProvider,
} from "./providers/mock-media";
import { classifyProviderError, ProviderError, withTimeout } from "./errors";
import type { LLMProvider, LLMRequest, LLMResponse, ModelTier, UsageRecord } from "./types";

/**
 * Real-provider failure modes (production activation §10).
 *
 * A mock always answers correctly; a real LLM returns prose, half a JSON object, a refusal,
 * a 429 or nothing at all. None of those may corrupt domain state, and only some of them
 * are worth retrying.
 */
class ScriptedLLM implements LLMProvider {
  readonly name = "scripted";
  calls = 0;
  constructor(private readonly steps: (string | Error)[]) {}
  isAvailable() {
    return true;
  }
  modelForTier(_tier: ModelTier): string {
    return "scripted-model";
  }
  async complete(_req: LLMRequest): Promise<LLMResponse> {
    const step = this.steps[Math.min(this.calls, this.steps.length - 1)];
    this.calls += 1;
    if (step instanceof Error) throw step;
    return {
      text: step!,
      provider: this.name,
      model: "scripted-model",
      inputTokens: 10,
      outputTokens: 20,
      latencyMs: 1,
      costUsd: 0.0001,
    };
  }
}

const schema = z.object({ hook: z.string().min(1), seconds: z.number().int() });

function routerWith(llm: LLMProvider, records: UsageRecord[] = []) {
  return {
    router: new ModelRouter(
      {
        llm,
        image: new MockImageProvider(),
        video: new MockVideoProvider(),
        speech: new MockSpeechProvider(),
        translation: new MockTranslationProvider(),
      },
      {
        record: async (_ctx, u) => {
          records.push(u);
          return "gen_1";
        },
      },
    ),
    records,
  };
}

const call = (router: ModelRouter) =>
  router.runLLM({
    task: "hook_generation",
    input: {},
    system: "s",
    prompt: "p",
    schema,
    ctx: { organizationId: "o" },
  });

function httpError(status: number, message: string, headers?: Record<string, string>) {
  return Object.assign(new Error(message), { status, headers });
}

describe("§10 malformed provider output", () => {
  it("recovers from prose wrapped around the JSON", async () => {
    const { router } = routerWith(
      new ScriptedLLM(['Sure! Here you go:\n```json\n{"hook":"Try this","seconds":30}\n```']),
    );
    const res = await call(router);
    expect(res.data.hook).toBe("Try this");
  });

  it("retries a schema violation and accepts the repaired answer", async () => {
    const llm = new ScriptedLLM([
      '{"hook":"", "seconds":"thirty"}',
      '{"hook":"Repaired","seconds":30}',
    ]);
    const { router, records } = routerWith(llm);
    const res = await call(router);
    expect(res.data.hook).toBe("Repaired");
    expect(llm.calls).toBe(2);
    expect(records.at(-1)!.retryCount).toBe(1);
  });

  it("ignores extra fields rather than failing", async () => {
    const { router } = routerWith(
      new ScriptedLLM(['{"hook":"Fine","seconds":30,"unexpected":{"a":1}}']),
    );
    await expect(call(router)).resolves.toMatchObject({ data: { hook: "Fine" } });
  });

  it("gives up after three malformed answers and records the failure", async () => {
    const llm = new ScriptedLLM(["not json at all"]);
    const { router, records } = routerWith(llm);
    await expect(call(router)).rejects.toThrow();
    expect(llm.calls).toBe(3);
    const failure = records.at(-1)!;
    expect(failure.status).toBe("FAILED");
    expect(failure.error).toMatch(/SCHEMA|TRUNCATED|UNKNOWN/);
    expect(failure.credits).toBe(0);
  });

  it("treats a truncated generation as retryable", async () => {
    const llm = new ScriptedLLM(['{"hook":"Half a resp', '{"hook":"Complete","seconds":15}']);
    const { router } = routerWith(llm);
    await expect(call(router)).resolves.toMatchObject({ data: { hook: "Complete" } });
    expect(llm.calls).toBe(2);
  });
});

describe("§10 provider errors are classified before they are retried", () => {
  it("does not retry an authentication failure", async () => {
    const llm = new ScriptedLLM([httpError(401, "invalid x-api-key")]);
    const { router, records } = routerWith(llm);
    await expect(call(router)).rejects.toThrow(/invalid x-api-key/);
    expect(llm.calls, "an expired key cannot succeed on retry").toBe(1);
    expect(records.at(-1)!.error).toMatch(/^AUTH:/);
  });

  it("does not retry a content refusal", async () => {
    const llm = new ScriptedLLM([new Error("Anthropic refused request for task hook_generation")]);
    const { router, records } = routerWith(llm);
    await expect(call(router)).rejects.toThrow(/refused/);
    expect(llm.calls).toBe(1);
    expect(records.at(-1)!.error).toMatch(/^REFUSAL:/);
  });

  it("does not retry an invalid request", async () => {
    const llm = new ScriptedLLM([httpError(400, "model does not exist")]);
    const { router } = routerWith(llm);
    await expect(call(router)).rejects.toThrow();
    expect(llm.calls).toBe(1);
  });

  it("retries a rate limit and honours Retry-After", async () => {
    vi.useFakeTimers();
    try {
      const llm = new ScriptedLLM([
        httpError(429, "rate limit exceeded", { "retry-after": "2" }),
        '{"hook":"After the wait","seconds":30}',
      ]);
      const { router } = routerWith(llm);
      const promise = call(router);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(llm.calls, "must still be waiting out the Retry-After").toBe(1);
      await vi.advanceTimersByTimeAsync(1_500);
      await expect(promise).resolves.toMatchObject({ data: { hook: "After the wait" } });
    } finally {
      vi.useRealTimers();
    }
  });

  it("retries a 5xx", async () => {
    const llm = new ScriptedLLM([httpError(503, "overloaded"), '{"hook":"ok","seconds":5}']);
    const { router } = routerWith(llm);
    await expect(call(router)).resolves.toMatchObject({ data: { hook: "ok" } });
    expect(llm.calls).toBe(2);
  });

  it("classifies an unknown error as terminal rather than hammering the provider", () => {
    const err = classifyProviderError(new Error("something we have never seen"), "anthropic");
    expect(err.kind).toBe("UNKNOWN");
    expect(err.retryable).toBe(false);
  });
});

describe("§10 timeouts", () => {
  it("fails a hung call instead of blocking the job forever", async () => {
    vi.useFakeTimers();
    try {
      const never = new Promise<string>(() => {});
      const raced = withTimeout(never, 1000, "anthropic hook_generation");
      const assertion = expect(raced).rejects.toThrow(/timed out after 1s/);
      await vi.advanceTimersByTimeAsync(1500);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it("classifies a timeout as retryable", () => {
    expect(classifyProviderError(new Error("request timed out"), "fal").retryable).toBe(true);
  });

  it("passes a ProviderError through unchanged", () => {
    const original = new ProviderError("nope", { kind: "AUTH", provider: "sarvam" });
    expect(classifyProviderError(original, "sarvam")).toBe(original);
  });
});
