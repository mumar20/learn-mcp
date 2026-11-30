# Step 01 notes

**Live server:** https://learn-mcp-step-01.readyappsai.workers.dev/mcp

**Done when:** in Claude I type "Say hi to Ali", Claude shows that it called `greet` on my connector, and the reply contains "Hello, Ali". The same happens in ChatGPT. Both are served by my own deployed address ending in `/mcp`.

## How I checked it (30 November 2026)

- **Claude:** connected as a custom connector with no sign-in. Asked "Use Stockroom Step 01 to say hi to ali". Claude called `greet` with Name: Ali and got back "Hello, Ali! Nice to meet you." (`claude.png`)
- **ChatGPT:** added as a custom MCP server with no authentication. Asked "Hi Ali" with the connector selected. ChatGPT showed "Greeted Ali" and replied "Hello, Ali! Nice to meet you! 👋" (`chatgpt.png`)
- **Live address:** a GET to `/mcp` returns 405, and the MCP Inspector CLI lists `greet` and `get_time` and calls `greet` correctly.
- **Tests:** 3 tests pass: 20 greet calls at the same time each get their own name back, an empty name is refused, and an unknown time zone gets a clear error. Typecheck passes.

## Self-grade (end-of-step prompt)

| Area | Grade | Evidence |
| --- | --- | --- |
| Correctness | 9.5 | All tests pass; both clients call `greet`; bad input returns a fixable error instead of crashing |
| Security and tenant isolation | 9.5 | No secrets in the repo; both tools are read-only and hold no private data, so a public server is fine for now; inputs have length limits. Tenants start in step 4 and step 7 |
| Clarity of the code | 9.5 | Small files, comments explain why (the per-request factory, the Host header, the error result) |

## What I learned

I had added custom MCP servers to Claude many times, but I was not sure how they worked. Now I am. We use the MCP npm packages to create the server, then create the tools and give each one a description, which is what the model reads to decide when to call it. Then we run it locally. But running locally does not mean Claude or ChatGPT can connect to it, even though they run on my desktop, because their servers make the connection. So we deploy it, and the deploy gives us a URL. We add that URL with a name as an MCP server in Claude and ChatGPT, and test it. I experienced all of this myself, and it was great.

Statelessness: every tool call is a brand-new request. Cloudflare may reuse the same Worker, but each request gets a fresh MCP server and nothing is kept between calls, so one user's data can't reach another. My 20-calls-at-once test proves it. The chat memory lives in Claude or ChatGPT, not in my server; each call carries what the server needs.

## Still open

- When I typed only "say hi to Ali", Claude picked my Slack connector instead of `greet`. Naming the connector fixed it. Clearer tool descriptions are the real fix (step 02).
