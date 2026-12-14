import { describe, expect, it } from "vitest";
import { parseJsonBody } from "./json-body";

describe("parseJsonBody", () => {
  it("parses valid JSON", () => {
    expect(parseJsonBody('{"a":1}')).toEqual({ a: 1 });
  });

  it("turns malformed JSON into a 400, not a SyntaxError", () => {
    expect(() => parseJsonBody("{not json")).toThrow(
      expect.objectContaining({ status: 400, code: "INVALID_JSON" }),
    );
    expect(() => parseJsonBody("")).toThrow(expect.objectContaining({ status: 400 }));
  });
});
