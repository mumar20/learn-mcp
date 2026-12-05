import { describe, expect, it } from "vitest";
import { callTool, listenWhile, request, saveNote, send } from "./client";

type Resource = { uri: string; name: string; title?: string; description?: string; mimeType?: string };
type ReadResult = { contents: { uri: string; mimeType?: string; text: string }[] };

describe("notes as resources", () => {
  it("lists each note with its address and account", async () => {
    const id = await saveNote("Karachi Foods", "Called Ali, wants a price list on Friday.");

    const { resources } = await send<{ resources: Resource[] }>("resources/list", {});

    const note = resources.find((r) => r.uri === `note://${id}`);
    expect(note?.title).toContain("Karachi Foods");
    // Claude labels an attached note with its name, so the name must say who it is about.
    expect(note?.name).toContain("Karachi Foods");
    expect(note?.mimeType).toBe("text/plain");
  });

  it("offers one address pattern that covers every note", async () => {
    const { resourceTemplates } = await send<{ resourceTemplates: { uriTemplate: string }[] }>(
      "resources/templates/list",
      {},
    );
    expect(resourceTemplates.map((t) => t.uriTemplate)).toEqual(["note://{id}"]);
  });

  it("returns the note's full text when read", async () => {
    // Longer than the 80-character preview, so a preview would fail this.
    const text = `Called Ali about the winter order. ${"He wants more boxes. ".repeat(6)}Call back Friday.`;
    const id = await saveNote("Karachi Foods", text);
    const uri = `note://${id}`;

    const { contents } = await send<ReadResult>("resources/read", { uri }, uri);

    expect(contents).toHaveLength(1);
    expect(contents[0].uri).toBe(uri);
    expect(contents[0].text).toContain(text);
    // Without the account, the AI would not know who the attached note is about.
    expect(contents[0].text).toContain("Karachi Foods");
  });

  it("includes the note's tag when read", async () => {
    const uri = `note://${await saveNote("Karachi Foods", "Wants a price list.", "pricing")}`;
    const { contents } = await send<ReadResult>("resources/read", { uri }, uri);
    expect(contents[0].text).toContain("tag: pricing");
  });

  // The spec forbids answering a missing resource with an empty result.
  it.each(["note://n_000000000000", "note://karachi-foods"])("answers %s with a not-found error", async (uri) => {
    const { result, error } = await request("resources/read", { uri }, uri);
    expect(result).toBeUndefined();
    expect(error?.code).toBe(-32602);
    expect(error?.data).toEqual({ uri });
  });
});

describe("announcing that the list of notes changed", () => {
  // The first message is always the acknowledgement that we are listening.
  const announced = ["notifications/subscriptions/acknowledged", "notifications/resources/list_changed"];

  it("announces a new note", async () => {
    expect(await listenWhile(() => saveNote("Quetta Mart", "Visit next week."))).toEqual(announced);
  });

  it("announces a deleted note", async () => {
    const id = await saveNote("Quetta Mart", "Visit next week.");
    expect(await listenWhile(() => callTool("delete_note", { id }))).toEqual(announced);
  });
});
