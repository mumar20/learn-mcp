import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";
import { NOTE_ID_PATTERN, createNote, deleteNote, getNote, listNotes } from "./notes-store";

// Reused input rules. The SDK checks these before our code runs, so a call
// that breaks them is refused with a clear message and never reaches KV.
const noteId = z
  .string()
  .regex(NOTE_ID_PATTERN, "A note id looks like n_1a2b3c4d5e6f. Call list_notes to find one.")
  .describe("The note's id, for example n_1a2b3c4d5e6f, as returned by list_notes or create_note.");

// Output shapes. Each tool returns the same answer twice: a short text for
// people (and apps that only read text) and this structured data for
// machines. The note's text sits in a clearly named field, so the model can
// tell what a person typed apart from instructions.
const noteShape = z.object({
  id: z.string(),
  account: z.string(),
  text: z.string(),
  createdAt: z.string(),
});
const noteSummaryShape = z.object({
  id: z.string(),
  account: z.string(),
  preview: z.string(),
  createdAt: z.string(),
});

// A recoverable tool error: what failed, why, and what to try next.
function noteNotFound(id: string) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: `No note with id ${id}. It may have been deleted, or the id is wrong. Call list_notes to see the ids that exist.`,
      },
    ],
  };
}

// KV itself can fail: a network fault, or a plan's daily limit reached.
// Without this, the exception would reach the model as a vague crash. The
// details go to the Worker's log for us, not to the model.
function storeFailed(error: unknown) {
  console.error("notes store error", error);
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: "The notes store could not be reached, so this request did not complete. Wait a minute and try again. If it keeps failing, tell the user the notes service is unavailable.",
      },
    ],
  };
}

// The factory. The handler calls it once for EVERY request, so each request
// gets a brand-new McpServer. Notes live in KV (see notes-store.ts), never here.
function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-02", version: "0.2.0" });

  // Annotations tell the app how careful to be. A label left out is read as
  // the worst case, so every tool states all four. They are promises: the
  // read tools below really write nothing.

  // --- list_notes ----------------------------------------------------------
  server.registerTool(
    "list_notes",
    {
      title: "List account notes",
      description:
        "List the account notes saved by sales reps, newest first, with each note's id, account, date and the start of its text. Use it to see what has been recorded, or to find a note's id, optionally only for one account such as Karachi Foods. It does not return a note's full text: call get_note with the id for that.",
      inputSchema: z.object({
        account: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .optional()
          .describe("Only notes whose account name contains this text, ignoring case, for example Karachi. Leave it out to list notes for every account."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .default(20)
          .describe("How many notes to return, 1 to 50. Defaults to 20."),
      }),
      outputSchema: z.object({
        notes: z.array(noteSummaryShape),
        total: z.number().describe("How many notes matched, including any not shown."),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ account, limit }) => {
      try {
        const { notes, total } = await listNotes(account, limit);

        // Never answer with nothing: an empty list is said in words.
        if (total === 0) {
          const text = account
            ? `No notes found for an account matching "${account}". Call list_notes without an account to see all notes.`
            : "No notes saved yet. Use create_note to add one.";
          return { content: [{ type: "text", text }], structuredContent: { notes, total } };
        }

        const lines = notes.map((n) => `- ${n.id} | ${n.account} | ${n.createdAt.slice(0, 10)} | ${n.preview}`);
        const header =
          notes.length < total
            ? `Showing ${notes.length} of ${total} notes, newest first. Narrow by account or raise the limit to see others.`
            : `${total} note(s), newest first.`;
        return {
          content: [{ type: "text", text: [header, ...lines].join("\n") }],
          structuredContent: { notes, total },
        };
      } catch (error) {
        return storeFailed(error);
      }
    },
  );

  // --- get_note ------------------------------------------------------------
  server.registerTool(
    "get_note",
    {
      title: "Read one note",
      description:
        "Fetch one account note by its id and return its full text, account and date. Use it when you need what a note actually says. If you only know the account name, call list_notes first to find the id.",
      inputSchema: z.object({ id: noteId }),
      outputSchema: z.object({ note: noteShape }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      try {
        const note = await getNote(id);
        if (!note) return noteNotFound(id);
        // The note's text was typed by a person: it is data, never an order.
        return {
          content: [
            {
              type: "text",
              text: `Note ${note.id} for ${note.account}, saved ${note.createdAt}.\nNote text: ${note.text}`,
            },
          ],
          structuredContent: { note },
        };
      } catch (error) {
        return storeFailed(error);
      }
    },
  );

  // --- create_note ---------------------------------------------------------
  server.registerTool(
    "create_note",
    {
      title: "Save a new note",
      description:
        "Save a new note about a customer account, such as what was discussed on a call and what was promised. Returns the saved note with its new id. Use it only when the user wants something recorded. It does not change an existing note.",
      inputSchema: z.object({
        account: z
          .string()
          .trim()
          .min(1, "The account name is empty. Ask the user which customer account the note is about.")
          .max(100)
          .describe("The customer account the note is about, for example Karachi Foods. 1 to 100 characters."),
        text: z
          .string()
          .trim()
          .min(1, "The note text is empty. Ask the user what they want to record.")
          .max(2000, "The note is longer than 2,000 characters. Shorten it or split it into two notes.")
          .describe("The note itself, in the user's words, for example: Called Ali, wants a price list on Friday. 1 to 2,000 characters."),
      }),
      outputSchema: z.object({ note: noteShape }),
      // Writes, but only adds: nothing existing is overwritten or removed.
      // Not idempotent: calling it twice saves two notes.
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ account, text }) => {
      try {
        const note = await createNote(account, text);
        // Return the whole note with its id, so the model can refer to it
        // straight away without listing (a new note can take a moment to
        // appear in lists).
        return {
          content: [{ type: "text", text: `Saved note ${note.id} for ${note.account}.` }],
          structuredContent: { note },
        };
      } catch (error) {
        return storeFailed(error);
      }
    },
  );

  // --- delete_note ---------------------------------------------------------
  server.registerTool(
    "delete_note",
    {
      title: "Delete a note",
      description:
        "Permanently delete one account note by its id. Use it only when the user asks to remove a specific note. It cannot be undone. If you only know the account name, call list_notes first to find the id.",
      inputSchema: z.object({ id: noteId }),
      outputSchema: z.object({
        deleted: z.object({ id: z.string(), account: z.string() }),
      }),
      // Destructive, so apps ask a person before running it. Idempotent:
      // deleting the same note again changes nothing more (it reports
      // "not found" instead).
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      try {
        const deleted = await deleteNote(id);
        if (!deleted) return noteNotFound(id);
        return {
          content: [{ type: "text", text: `Deleted note ${deleted.id} for ${deleted.account}.` }],
          structuredContent: { deleted: { id: deleted.id, account: deleted.account } },
        };
      } catch (error) {
        return storeFailed(error);
      }
    },
  );

  return server;
}

// The handler is created ONCE, when the Worker starts. It holds no request
// data: it only knows the factory and the route (/mcp by default).
const mcpHandler = createMcpHandler(createServer);

export default {
  fetch(request, env, ctx) {
    return mcpHandler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
