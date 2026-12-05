import { describe, expect, it } from "vitest";
import { send } from "./client";

type Prompt = { name: string; title?: string; arguments?: { name: string; required?: boolean }[] };
type PromptResult = { messages: { role: string; content: { type: string; text: string } }[] };

// Runs the prompt as an app does, and returns the message it would put in the chat.
async function summarizeNotes(args: Record<string, string>): Promise<string> {
  const { messages } = await send<PromptResult>(
    "prompts/get",
    { name: "summarize_notes", arguments: args },
    "summarize_notes",
  );
  expect(messages).toHaveLength(1);
  expect(messages[0].role).toBe("user");
  return messages[0].content.text;
}

describe("the summarize_notes prompt", () => {
  it("is offered with one optional input, the tag", async () => {
    const { prompts } = await send<{ prompts: Prompt[] }>("prompts/list", {});
    expect(prompts.map((p) => p.name)).toEqual(["summarize_notes"]);
    expect(prompts[0].title).toBeTruthy();
    expect(prompts[0].arguments?.map((a) => [a.name, a.required ?? false])).toEqual([["tag", false]]);
  });

  it("tells the model which tools and resources to use", async () => {
    const message = await summarizeNotes({});
    expect(message).toContain("list_notes");
    expect(message).toContain("get_note");
    expect(message).toContain("note://");
  });

  it("asks only for notes with the tag, when one is given", async () => {
    expect(await summarizeNotes({ tag: "pricing" })).toContain('tag "pricing"');
  });

  // Some apps send an empty box as "" instead of leaving the input out.
  it("treats an empty tag as no tag", async () => {
    expect(await summarizeNotes({ tag: "" })).toBe(await summarizeNotes({}));
  });
});
