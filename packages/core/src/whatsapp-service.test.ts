import { describe, expect, it } from "vitest";
import { parseCommand } from "./whatsapp-service";

describe("whatsapp command parsing", () => {
  it("parses numbered replies and buttons", () => {
    expect(parseCommand("approve 2")).toEqual({ action: "APPROVE", index: 2, note: undefined });
    expect(parseCommand("reject 3 too generic")).toEqual({
      action: "REJECT",
      index: 3,
      note: "too generic",
    });
    expect(parseCommand("edit 1 make it Hinglish")).toEqual({
      action: "EDIT",
      index: 1,
      note: "make it Hinglish",
    });
    expect(parseCommand("", "approve:opp_1")).toEqual({
      action: "APPROVE",
      opportunityId: "opp_1",
    });
    expect(parseCommand("hello")).toBeNull();
  });
});
