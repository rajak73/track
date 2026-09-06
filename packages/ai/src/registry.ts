import { AnthropicLLMProvider } from "./providers/anthropic-llm";
import { OpenAILLMProvider } from "./providers/openai-llm";
import { MockLLMProvider } from "./providers/mock-llm";
import {
  MockImageProvider,
  MockSpeechProvider,
  MockTranslationProvider,
  MockVideoProvider,
} from "./providers/mock-media";
import { SarvamSpeechProvider, SarvamTranslationProvider } from "./providers/sarvam";
import { FalImageProvider, FalVideoProvider } from "./providers/fal";
import { FalVideoProvider as FalVideoV2, readFalVideoConfig } from "./providers/fal-video";
import type { AIServices } from "./router";
import type { LLMProvider } from "./types";

export interface AIProviderStatus {
  llm: string;
  image: string;
  video: string;
  speech: string;
  translation: string;
  mode: "mock" | "partial" | "live";
}

/** Chooses providers from env. Any missing credential falls back to a mock, never a crash. */
export function createAIServices(env: NodeJS.ProcessEnv = process.env): AIServices {
  const pref = (env.AI_PROVIDER ?? "auto").toLowerCase();
  const anthropic = new AnthropicLLMProvider(env.ANTHROPIC_API_KEY);
  const openai = new OpenAILLMProvider(env.OPENAI_API_KEY);
  const mock = new MockLLMProvider();
  let llm: LLMProvider = mock;
  if (pref === "anthropic" && anthropic.isAvailable()) llm = anthropic;
  else if (pref === "openai" && openai.isAvailable()) llm = openai;
  else if (pref === "auto")
    llm = anthropic.isAvailable() ? anthropic : openai.isAvailable() ? openai : mock;

  const falImage = new FalImageProvider(env.FAL_KEY);
  // VIDEO_PROVIDER lets a future provider replace fal without touching call sites.
  const videoPref = (env.VIDEO_PROVIDER ?? "auto").toLowerCase();
  const falVideoConfig = readFalVideoConfig(env);
  const falVideo =
    videoPref === "mock" || !falVideoConfig
      ? new FalVideoProvider(undefined)
      : new FalVideoV2(falVideoConfig);
  const sarvamTts = new SarvamSpeechProvider(env.SARVAM_API_KEY);
  const sarvamTr = new SarvamTranslationProvider(env.SARVAM_API_KEY);
  const forceMock = pref === "mock";
  return {
    llm,
    image: !forceMock && falImage.isAvailable() ? falImage : new MockImageProvider(),
    video: !forceMock && falVideo.isAvailable() ? falVideo : new MockVideoProvider(),
    speech: !forceMock && sarvamTts.isAvailable() ? sarvamTts : new MockSpeechProvider(),
    translation: !forceMock && sarvamTr.isAvailable() ? sarvamTr : new MockTranslationProvider(),
  };
}

export function describeAIServices(s: AIServices): AIProviderStatus {
  const names = {
    llm: s.llm.name,
    image: s.image.name,
    video: s.video.name,
    speech: s.speech.name,
    translation: s.translation.name,
  };
  const mocks = Object.values(names).filter((n) => n === "mock").length;
  return { ...names, mode: mocks === 5 ? "mock" : mocks === 0 ? "live" : "partial" };
}
