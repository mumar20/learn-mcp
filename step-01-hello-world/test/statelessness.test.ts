import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// MCP revision 2026-07-28 is stateless: every request carries the protocol
// version in a header and in _meta, and the Mcp-Method header must match the
// method in the body.
const PROTOCOL_VERSION = "2026-07-28";

// The parts of a tools/call result these tests read.
type ToolResult = {
  isError?: boolean;
  content: { type: string; text: string }[];
  structuredContent?: Record<string, string>;
};

// Sends one tools/call straight to our Worker's fetch handler and returns
// the tool's result.
async function callTool(tool: string, args: Record<string, unknown>, id: number): Promise<ToolResult> {
  const response = await exports.default.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        // A real client always sends Host. The handler refuses requests
        // without one, as protection against DNS-rebinding attacks.
        Host: "localhost",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": PROTOCOL_VERSION,
        "Mcp-Method": "tools/call",
        "Mcp-Name": tool,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: {
          name: tool,
          arguments: args,
          _meta: {
            "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
            "io.modelcontextprotocol/clientCapabilities": {},
            "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1.0.0" },
          },
        },
      }),
    }),
  );

  expect(response.status).toBe(200);
  const body = (await response.json()) as { id: number; result: ToolResult };
  expect(body.id).toBe(id); // the reply belongs to this request
  return body.result;
}

describe("statelessness", () => {
  it("answers 20 concurrent greet calls, each with its own name", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `Person${i + 1}`);

    // All 20 requests start before any of them finishes. Promise.all waits
    // for them together, so they really overlap instead of running in turn.
    const results = await Promise.all(names.map((name, i) => callTool("greet", { name }, i + 1)));

    // Each reply must name the person from ITS request, and nobody else.
    results.forEach((result, i) => {
      expect(result.structuredContent?.greeting).toBe(`Hello, ${names[i]}! Nice to meet you.`);
    });
  });
});

// Bad input must come back as a normal result marked isError, with a message
// the model can act on, never as a crash.
describe("recoverable errors", () => {
  it("refuses an empty name before greet runs", async () => {
    const result = await callTool("greet", { name: "" }, 101);
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("Input validation error");
  });

  it("explains an unknown time zone in get_time", async () => {
    const result = await callTool("get_time", { timezone: "Karachi" }, 102);
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Unknown time zone "Karachi"');
  });
});
