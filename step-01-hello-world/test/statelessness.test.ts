import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// MCP revision 2026-07-28 is stateless: every request carries the protocol
// version in a header and in _meta, and the Mcp-Method header must match the
// method in the body.
const PROTOCOL_VERSION = "2026-07-28";

// Sends one tools/call for greet straight to our Worker's fetch handler and
// returns the greeting from the structured result.
async function callGreet(name: string, id: number): Promise<string> {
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
        "Mcp-Name": "greet",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: {
          name: "greet",
          arguments: { name },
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
  const body = (await response.json()) as {
    id: number;
    result: { structuredContent: { greeting: string } };
  };
  expect(body.id).toBe(id); // the reply belongs to this request
  return body.result.structuredContent.greeting;
}

describe("statelessness", () => {
  it("answers 20 concurrent greet calls, each with its own name", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `Person${i + 1}`);

    // All 20 requests start before any of them finishes. Promise.all waits
    // for them together, so they really overlap instead of running in turn.
    const greetings = await Promise.all(names.map((name, i) => callGreet(name, i + 1)));

    // Each reply must name the person from ITS request, and nobody else.
    greetings.forEach((greeting, i) => {
      expect(greeting).toBe(`Hello, ${names[i]}! Nice to meet you.`);
    });
  });
});
