// A DELIBERATELY BADLY DESIGNED version of get_note, kept for comparison only.
// Nothing imports this file, so Wrangler never bundles it and it is not part
// of the deployed server. See comparison.md beside it for what is wrong.
//
// Do not copy this pattern.

import { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

export function registerBadNoteTool(server: McpServer): void {
  server.registerTool(
    // Fault 1: a vague name. "note" could mean read, save or delete.
    "note",
    {
      // Fault 2: no description at all, so the model must guess what the
      // tool does, when to use it and what to pass.
      // Fault 3: a loose schema. Any text, of any length, with no hint that
      // it must be an id the server made.
      inputSchema: z.object({ q: z.string() }),
      // Fault 4: no annotations and no title, so apps assume the worst case
      // (it may change or delete data and reach outside systems).
      // Fault 5: no output schema, so there is no structured result.
    },
    async ({ q }) => {
      const raw = await env.NOTES.get(`note:${q}`);
      if (!raw) {
        // Fault 6: a dead-end error with no reason and no next step.
        return { content: [{ type: "text", text: "not found" }] };
      }
      // Fault 7: the stored JSON goes back as one unlabelled blob, so a
      // person's words and the system's fields are mixed together.
      return { content: [{ type: "text", text: raw }] };
    },
  );
}
