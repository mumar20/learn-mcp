# Step 03 notes

**Live server:** https://learn-mcp-step-03.readyappsai.workers.dev/mcp

**Done when:** in Claude I can attach one note to a chat and run the summary request. Where an app doesn't show one of them, I run it in the MCP Inspector, and these notes say what each app shows today.

**Where the notes live:** step 03 has its own store, so testing here never changes the notes a grader sees in step 02.

## Ready-made request (prompt) or skill?

The user, Sara, picks the ready-made request. The skill is picked by the AI assistant, based on the instructions. When it sees the instructions, it can decide whether a skill fits better, and it picks that.

**When each one loads:** the ready-made request's text appears in the chat when Sara clicks the plus button and picks it from the menu. With a skill, when a user gives instructions, the AI checks the title and the short description of the skill. If it thinks the skill can be a good fit, it digs deeper and reads the whole skill. It does not read all the skills at the start like a full book.

**Why ready-made requests are rarely used:** if Sara is new, she doesn't see the ready-made request, because it only appears when she clicks the plus button. If she just types "prepare my weekly review", the AI checks for the best skill. If that skill fits, it uses it and responds to Sara.

## Tool, resource or prompt?

My rule: if the AI chooses it, it's a tool. If Sara chooses it, it's a resource (a note she attaches) or a prompt (a request she starts).

| Feature | What it is | Who chooses | Why |
| --- | --- | --- | --- |
| `list_notes` | Tool | The AI | It has to find notes by itself to answer Sara's question |
| `get_note` | Tool | The AI | It opens a note when it needs the full text |
| `create_note` | Tool | The AI, when Sara asks to save something | It saves data, and only a tool should change anything |
| `delete_note` | Tool | The AI, and Sara approves first | It removes data, so the app can ask before it runs |
| `note://{id}` | Resource | Sara | She knows which note matters, so she attaches it |
| `summarize_notes` | Prompt | Sara | She starts a common task without typing it all |

**Should anything move?** Nothing now. In step 10, `summarize_notes` would be better as a skill, because the AI can find a skill by itself and Sara doesn't need to know about the menu.

## How each app shows them (5 December 2026)

| App | Attach a note | The `summarize_notes` request |
| --- | --- | --- |
| Claude | Works: **+**, then **Plugins**, then **Files** (`claude.png`) | I couldn't find it |
| ChatGPT | Not in the part of the **+** menu I could see. Asking works: I typed `@Stockroom Step 03` and it answered from the note (`chatgpt.png`) | Not in the part of the **+** menu I could see |
| MCP Inspector | Works (`inspector-resource.png`) | Works with the tag `pricing` (`inspector-prompt.png`) |

## How to run it

Run these from inside `step-03-resources-and-prompts`:

```bash
npm install          # once, to get the packages
npm run typecheck    # checks the TypeScript
npm test             # runs the 29 tests
npm run dev          # local server at http://localhost:8787/mcp
npm run deploy       # publishes it to Cloudflare
```

- **Before the first deploy,** sign in with `npx wrangler login`. A new fork also needs its own notes store: `npx wrangler kv namespace create learn-mcp-step-03-notes --binding NOTES`. Paste the id it prints into `wrangler.jsonc`.
- **To try it without Claude,** I point the MCP Inspector at the local or live `/mcp` address.
- **To use it in Claude or ChatGPT,** I add the live `/mcp` address as a custom connector.

## Self-grade (end-of-step prompt)

| Area | Grade | Evidence |
| --- | --- | --- |
| Correctness | 9.5 | All 29 tests pass. Notes can be attached, a missing note gives an error, and the summary request works with and without a tag. The final check found that a note's tag was missing from its text, and that is fixed |
| Security and tenant isolation | 9.5 | No secrets in the repo. Delete is labelled destructive, a note's text is labelled as data, and errors don't show technical details. No sign-in until step 4 (see below) |
| Clarity of the code | 9.5 | Each tool, resource and prompt reads top to bottom, and comments explain why |

## Still open

- **No sign-in yet:** anyone with the address can read, save or delete notes, so I only use invented notes. Step 4 adds sign-in.
- **The summary request:** I haven't found it in Claude or ChatGPT, so I ran it in the MCP Inspector.

## Reflection

- **What I learned:** A tool is like a hammer: we use it for one specific thing, and the AI decides when to use it. To send an email, it uses a Gmail tool. A resource is additional information that we, as users, decide to attach to our prompt.
- **What was hard and how I got past it:** The hard part was the ready-made prompts. I didn't get them at first. I also thought the plus button was for opening files from my computer, but I was wrong. I opened Claude and tried it in practice, and then it was clear to me.
- **What I will learn next on my own:** I have worked as a backend and frontend engineer, so I know how applications work. I want to learn how MCP apps are installed in AI assistants like ChatGPT, Claude, Muse, Grok or Gemini, and how authentication works: they use our server, so how do they authenticate users so each one sees their own data? I have some idea, but I want to learn that part.
