import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { NotFoundError, UnauthorizedError } from "@growthos/shared";

const runLLM = vi.fn();
const requireApiUser = vi.fn();
const authorizeBrand = vi.fn();
const listUserOrganizations = vi.fn();
const listBrandsForUser = vi.fn();

vi.mock("@/lib/session", () => ({ requireApiUser: () => requireApiUser() }));
vi.mock("@growthos/core", () => ({
  getRouter: () => ({ runLLM }),
  authorizeBrand: (...a: unknown[]) => authorizeBrand(...a),
  listUserOrganizations: (...a: unknown[]) => listUserOrganizations(...a),
  listBrandsForUser: (...a: unknown[]) => listBrandsForUser(...a),
}));

const { POST } = await import("./route");

const USER = {
  id: "user_1",
  email: "owner@salon.in",
  name: "Asha",
  image: null,
  isSuperAdmin: false,
};

function post(body: unknown) {
  return POST(
    new NextRequest("http://localhost/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({}) },
  );
}

// These tests exercise the in-process limiter, never a developer's local Redis.
process.env.REDIS_URL = "";

beforeEach(() => {
  vi.clearAllMocks();
  requireApiUser.mockResolvedValue({ ...USER, id: `user_${Math.random()}` });
  listUserOrganizations.mockResolvedValue([{ id: "org_mine", name: "My Salon Group" }]);
  listBrandsForUser.mockResolvedValue([{ id: "brand_mine", name: "Glow Salon" }]);
  runLLM.mockResolvedValue({ data: { message: "Hello!" } });
});

describe("POST /api/chat", () => {
  it("rejects a request without a session and never calls the model", async () => {
    requireApiUser.mockRejectedValue(new UnauthorizedError());
    const res = await post({ message: "hi" });
    expect(res.status).toBe(401);
    expect(runLLM).not.toHaveBeenCalled();
  });

  it("bills usage to the caller's own organization, ignoring ids in the body", async () => {
    const res = await post({
      message: "hi",
      context: { orgs: [{ id: "org_victim", name: "Someone else" }] },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, data: { message: "Hello!" } });
    const call = runLLM.mock.calls[0]![0];
    expect(call.ctx).toEqual({ organizationId: "org_mine", brandId: undefined });
    expect(call.system).toContain("My Salon Group");
    expect(call.system).not.toContain("Someone else");
  });

  it("checks a supplied brand against the caller's memberships", async () => {
    authorizeBrand.mockResolvedValue({
      brandId: "brand_mine",
      brand: { organizationId: "org_mine" },
    });
    await post({ message: "hi", brandId: "brand_mine" });
    expect(authorizeBrand).toHaveBeenCalledWith(expect.any(String), "brand_mine", "brand:read");
    expect(runLLM.mock.calls[0]![0].ctx).toEqual({
      organizationId: "org_mine",
      brandId: "brand_mine",
    });
  });

  it("refuses another tenant's brand", async () => {
    authorizeBrand.mockRejectedValue(new NotFoundError("Brand not found"));
    const res = await post({ message: "hi", brandId: "brand_other_tenant" });
    expect(res.status).toBe(404);
    expect(runLLM).not.toHaveBeenCalled();
  });

  it("validates the message", async () => {
    expect((await post({ message: "   " })).status).toBe(422);
    expect((await post({ message: "x".repeat(2001) })).status).toBe(422);
    expect(runLLM).not.toHaveBeenCalled();
  });

  it("does not leak provider errors to the client", async () => {
    runLLM.mockRejectedValue(new Error("upstream key sk-live-123 rejected"));
    const res = await post({ message: "hi" });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("sk-live-123");
  });

  it("rate limits each user", async () => {
    requireApiUser.mockResolvedValue({ ...USER, id: "user_chatty" });
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) statuses.push((await post({ message: "hi" })).status);
    expect(statuses.slice(0, 20).every((s) => s === 200)).toBe(true);
    expect(statuses[20]).toBe(429);
  });
});
