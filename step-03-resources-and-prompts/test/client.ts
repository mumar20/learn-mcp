import { createExecutionContext } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { expect } from "vitest";
import worker from "../src/index";

// A tiny MCP client shared by the test files. It sends requests straight to
// our Worker's fetch handler, using a local KV store, never the deployed one.

// MCP revision 2026-07-28 is stateless: every request carries the protocol
// version in a header and in _meta, and the Mcp-Method header must match the
// method in the body.
const PROTOCOL_VERSION = "2026-07-28";

// The parts of a tools/call result these tests read.
export type ToolResult = {
  isError?: boolean;
  content: { type: string; text: string }[];
  structuredContent?: Record<string, any>; // any: the tests read different fields per tool
};

export type RpcReply<T> = {
  id: number;
  result?: T;
  error?: { code: number; message: string; data?: unknown };
};

let nextId = 1;

// The type of a request that arrives at a Worker.
const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

// Builds one JSON-RPC request.
// `mcpName` is what the request is about: the tool's or prompt's name, or the
// resource's address. Those requests must repeat it in the Mcp-Name header.
function mcpRequest(id: number, method: string, params: Record<string, unknown>, mcpName?: string) {
  return new IncomingRequest("http://localhost/mcp", {
    method: "POST",
    headers: {
      // A real client always sends Host. The handler refuses requests
      // without one, as protection against DNS-rebinding attacks.
      Host: "localhost",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": PROTOCOL_VERSION,
      "Mcp-Method": method,
      ...(mcpName ? { "Mcp-Name": mcpName } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientCapabilities": {},
          "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1.0.0" },
        },
      },
    }),
  });
}

// Sends a request and returns the whole reply, whether a result or an error.
export async function request<T>(method: string, params: Record<string, unknown>, mcpName?: string): Promise<RpcReply<T>> {
  const id = nextId++;
  const response = await exports.default.fetch(mcpRequest(id, method, params, mcpName));
  const body = (await response.json()) as RpcReply<T>;
  expect(body.id).toBe(id); // the reply belongs to this request
  return body;
}

// Sends a request that must succeed and returns its result.
export async function send<T>(method: string, params: Record<string, unknown>, mcpName?: string): Promise<T> {
  const { result, error } = await request<T>(method, params, mcpName);
  expect(error).toBeUndefined();
  return result as T;
}

export function callTool(tool: string, args: Record<string, unknown>): Promise<ToolResult> {
  return send<ToolResult>("tools/call", { name: tool, arguments: args }, tool);
}

// Saves a note through the real tool and returns its id.
export async function saveNote(account: string, text: string, tag?: string): Promise<string> {
  const created = await callTool("create_note", { account, text, tag });
  return created.structuredContent?.note.id;
}

// Opens a stream that listens for "the list of notes changed", runs `action`,
// and returns the methods of the first two messages that arrive.
//
// It calls the handler directly instead of through exports.default. The test
// tool switches off a runtime setting (handle_cross_request_promise_resolution)
// that lets one request wake another request's waiting stream. `npm run dev`
// and the deployed Worker have it on.
export async function listenWhile(action: () => Promise<unknown>): Promise<string[]> {
  const listen = mcpRequest(nextId++, "subscriptions/listen", { notifications: { resourcesListChanged: true } });
  const response = await worker.fetch(listen, env, createExecutionContext());
  const reader = response.body!.getReader();
  const nextMethod = async () => {
    const { value } = await reader.read();
    const message = new TextDecoder().decode(value);
    return message.match(/"method":"([^"]+)"/)?.[1] ?? message;
  };

  const first = await nextMethod();
  await action();
  const second = await nextMethod();
  await reader.cancel();
  return [first, second];
}
