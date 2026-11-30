import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

// The factory. The handler calls it once for EVERY request, so each request
// gets a brand-new McpServer with its own tools. Nothing about a request is
// kept here or anywhere at module level.
function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-01", version: "0.1.0" });

  // --- greet -------------------------------------------------------------
  server.registerTool(
    "greet",
    {
      title: "Greet someone",
      // The model picks a tool from this text alone, so it says WHEN to use it.
      description:
        "Say hello to a person by name. Use this when the user asks you to greet, welcome or say hi to someone. Returns a short, friendly greeting.",
      inputSchema: z.object({
        // The SDK checks this schema before our function runs, so a missing,
        // empty or over-long name is refused here and never reaches our code.
        name: z
          .string()
          .min(1)
          .max(80)
          .describe("The person's name as the user gave it, for example Ali. 1 to 80 characters."),
      }),
      outputSchema: z.object({ greeting: z.string() }),
      // Read-only: it changes nothing. ChatGPT asks the user to confirm
      // every call to a tool that is not marked read-only.
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ name }) => {
      const greeting = `Hello, ${name}! Nice to meet you.`;
      return {
        content: [{ type: "text", text: greeting }], // short summary for the model
        structuredContent: { greeting }, // the same answer as data
      };
    },
  );

  // --- get_time ----------------------------------------------------------
  server.registerTool(
    "get_time",
    {
      title: "Get the current time",
      description:
        "Get the current date and time, optionally in a given time zone. Use this when the user asks what time or date it is, now or in a place. Pass an IANA time zone name such as Asia/Karachi or America/New_York. If no time zone is given, the time is in UTC.",
      inputSchema: z.object({
        timezone: z
          .string()
          .min(1)
          .max(64)
          .optional()
          .describe(
            "IANA time zone name, for example Asia/Karachi or Europe/London. Leave it out to get UTC.",
          ),
      }),
      outputSchema: z.object({
        timezone: z.string(),
        utc: z.string(),
        local: z.string(),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ timezone = "UTC" }) => {
      let formatter: Intl.DateTimeFormat;
      try {
        // Intl throws a RangeError for a name it does not know, e.g. "Karachi".
        formatter = new Intl.DateTimeFormat("en-GB", {
          timeZone: timezone,
          dateStyle: "full",
          timeStyle: "long",
        });
      } catch {
        // A recoverable tool error: a normal result marked isError, with a
        // message the model can act on (fix the name and call again).
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Unknown time zone "${timezone}". Use an IANA time zone name such as "Asia/Karachi" or "Europe/London", or leave it out to get UTC.`,
            },
          ],
        };
      }

      const now = new Date();
      const result = {
        timezone,
        utc: now.toISOString(),
        local: formatter.format(now),
      };
      return {
        content: [{ type: "text", text: `It is ${result.local} (${timezone}).` }],
        structuredContent: result,
      };
    },
  );

  return server;
}

// The handler is created ONCE, when the Worker starts. It holds no request
// data: it only knows the factory and the route (/mcp by default).
const mcpHandler = createMcpHandler(createServer);

// The Worker's entry point. Cloudflare calls fetch for every HTTP request.
// We export an object with fetch, not the handler itself, as Cloudflare's
// handler API page asks.
export default {
  fetch(request, env, ctx) {
    return mcpHandler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
