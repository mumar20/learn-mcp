import { describe, expect, it } from "vitest";
import { type ToolResult, callTool, send } from "./client";

function textOf(result: ToolResult): string {
  return result.content[0].text;
}

// Pulls the note id (n_ + 12 hex characters) out of a create_note reply.
function idFrom(result: ToolResult): string {
  const match = textOf(result).match(/n_[a-f0-9]{12}/);
  expect(match).not.toBeNull();
  return match![0];
}

describe("notes", () => {
  it("says so in words when there are no notes", async () => {
    const result = await callTool("list_notes", {});
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toContain("No notes saved yet");
  });

  it("creates a note, reads it back by id, and deletes it", async () => {
    const created = await callTool("create_note", {
      account: "Karachi Foods",
      text: "Called Ali, wants a price list on Friday.",
    });
    const id = idFrom(created);

    const read = await callTool("get_note", { id });
    expect(textOf(read)).toContain("Karachi Foods");
    expect(textOf(read)).toContain("wants a price list on Friday");

    const deleted = await callTool("delete_note", { id });
    expect(textOf(deleted)).toContain(`Deleted note ${id}`);

    const readAgain = await callTool("get_note", { id });
    expect(readAgain.isError).toBe(true);
  });

  // Same idea as step 1's test: many calls at once, and each one must keep
  // its own data. Nothing may be shared through a top-level variable.
  it("keeps 20 notes created at the same time apart", async () => {
    const accounts = Array.from({ length: 20 }, (_, i) => `Account ${i + 1}`);
    const created = await Promise.all(
      accounts.map((account) => callTool("create_note", { account, text: `Note for ${account}` })),
    );

    const ids = created.map(idFrom);
    expect(new Set(ids).size).toBe(20); // every note got its own id

    const reads = await Promise.all(ids.map((id) => callTool("get_note", { id })));
    reads.forEach((read, i) => {
      expect(textOf(read)).toContain(`Note text: Note for ${accounts[i]}`);
    });
  });

  it("returns both a text summary and structured data", async () => {
    const created = await callTool("create_note", { account: "Quetta Mart", text: "Visit next week." });
    expect(textOf(created)).toContain("Saved note");
    expect(created.structuredContent?.note.account).toBe("Quetta Mart");

    const read = await callTool("get_note", { id: created.structuredContent?.note.id });
    expect(read.structuredContent?.note.text).toBe("Visit next week.");

    const list = await callTool("list_notes", { account: "Quetta" });
    expect(list.structuredContent?.total).toBe(1);
    expect(list.structuredContent?.notes[0].id).toBe(created.structuredContent?.note.id);
  });

  it("lists only the notes for the account asked about", async () => {
    await callTool("create_note", { account: "Lahore Traders", text: "Wants samples." });
    await callTool("create_note", { account: "Karachi Foods", text: "Price list on Friday." });

    const result = await callTool("list_notes", { account: "karachi" });
    expect(textOf(result)).toContain("Karachi Foods");
    expect(textOf(result)).not.toContain("Lahore Traders");
  });

  it("lists only the notes with the tag asked about, ignoring case", async () => {
    await callTool("create_note", { account: "Karachi Foods", text: "Wants a price list.", tag: "Pricing" });
    await callTool("create_note", { account: "Lahore Traders", text: "Wants samples." });

    const result = await callTool("list_notes", { tag: "pricing" });
    expect(result.structuredContent?.notes.map((n: { account: string }) => n.account)).toEqual(["Karachi Foods"]);
  });
});

// The labels apps use to decide when to ask a person first. Leaving one out
// means the worst case, so each tool must state all of them, plus a title.
describe("annotations", () => {
  type ListedTool = {
    name: string;
    title?: string;
    annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean };
  };

  it("labels each tool truthfully", async () => {
    const { tools } = await send<{ tools: ListedTool[] }>("tools/list", {});
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));

    expect(Object.keys(byName).sort()).toEqual(["create_note", "delete_note", "get_note", "list_notes"]);
    for (const tool of tools) {
      expect(tool.title).toBeTruthy();
      expect(tool.annotations.openWorldHint).toBe(false); // nothing reaches outside systems
    }

    expect(byName.list_notes.annotations.readOnlyHint).toBe(true);
    expect(byName.get_note.annotations.readOnlyHint).toBe(true);

    expect(byName.create_note.annotations.readOnlyHint).toBe(false);
    expect(byName.create_note.annotations.destructiveHint).toBe(false);

    expect(byName.delete_note.annotations.readOnlyHint).toBe(false);
    expect(byName.delete_note.annotations.destructiveHint).toBe(true);
  });
});

// Bad calls come back as normal results marked isError, saying what failed,
// why, and what to try next, so the model can recover instead of guessing.
describe("recoverable errors", () => {
  it("explains a note id that does not exist and points to list_notes", async () => {
    const result = await callTool("get_note", { id: "n_000000000000" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("No note with id n_000000000000");
    expect(textOf(result)).toContain("Call list_notes");
  });

  it("refuses an invented id such as an account name before reaching KV", async () => {
    const result = await callTool("get_note", { id: "karachi-foods" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("Input validation error");
    expect(textOf(result)).toContain("Call list_notes to find one");
  });

  it("refuses a note with empty text", async () => {
    const result = await callTool("create_note", { account: "Karachi Foods", text: "   " });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("Input validation error");
  });

  it("reports deleting a missing note as an error, not a success", async () => {
    const result = await callTool("delete_note", { id: "n_000000000000" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("No note with id");
  });
});
