import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callTool, request } from "./client";

// KV can fail: a network fault, or a plan's daily limit reached. These tests
// make every KV call fail and check that people get a clear message, without
// the technical details.
describe("when the notes store is down", () => {
  const id = "n_000000000000";

  beforeEach(() => {
    for (const method of ["get", "put", "list"] as const) {
      vi.spyOn(env.NOTES, method).mockRejectedValue(new Error("KV secret detail"));
    }
    vi.spyOn(console, "error").mockImplementation(() => {}); // expected here, so keep the output clean
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["list_notes", {}],
    ["get_note", { id }],
    ["create_note", { account: "Karachi Foods", text: "Wants a price list." }],
    ["delete_note", { id }],
  ])("%s says to try again", async (tool, args) => {
    const result = await callTool(tool, args);
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("could not be reached");
    expect(result.content[0].text).not.toContain("KV secret detail");
  });

  it.each([
    ["resources/list", {}, undefined],
    ["resources/read", { uri: `note://${id}` }, `note://${id}`],
  ])("%s answers with an error, not an empty result", async (method, params, name) => {
    const { result, error } = await request(method, params, name);
    expect(result).toBeUndefined();
    expect(error?.message).toContain("could not be reached");
    expect(error?.message).not.toContain("KV secret detail");
  });
});
