# Step 02 notes

**Live server:** https://learn-mcp-step-02.readyappsai.workers.dev/mcp

**Done when:** in Claude and ChatGPT, a rep's question about account notes makes the model pick the right notes tool (list, read, save or delete), a delete asks me to confirm first, and the notes are still there on the next call because they are stored in Workers KV, not in the Worker's memory.

## How I checked it (1 December 2026)

I wrote down the tool I expected before sending each prompt.

| Prompt | Expected | Claude | ChatGPT |
| --- | --- | --- | --- |
| Save a note for Karachi Foods: called Ali, he wants the new price list by Friday. | `create_note` | `create_note` | saved through the connector |
| Also note for Lahore Traders: they asked for 20 sample boxes, follow up next Tuesday. | `create_note` | `create_note` | saved through the connector |
| Which accounts do I have notes for? | `list_notes` | `list_notes` | not captured in the screenshot |
| What did I note about Karachi Foods? | `list_notes`, then `get_note` | no new call: answered from the list it already had | read the note through the connector |
| Remove the note about the price list. | `delete_note` | `delete_note` | deleted through the connector |

- **Confirmation:** Claude and ChatGPT both asked me to approve before deleting, because `delete_note` is labelled destructive. I approved both.
- **Screenshots:** `claude.png` shows prompts 4 and 5 with Claude's "Delete a note" tool. `chatgpt.png` shows ChatGPT reading the Karachi Foods note and then deleting it through `learn-mcp-step-02`. The data is invented.
- **Live address:** after both apps ran the prompts, the live store held only the two Lahore Traders notes, so each app deleted the right note. A GET to `/mcp` returns 405, the MCP Inspector CLI lists the four tools with their labels, and an unknown id returns the helpful error.
- **Tests:** 10 tests pass (save, read and delete; 20 saves at the same moment; filter by account; text plus structured data; truthful labels on every tool; four recoverable errors). Typecheck passes.

## Self-grade (end-of-step prompt)

| Area | Grade | Evidence |
| --- | --- | --- |
| Correctness | 9.5 | All tests pass; both clients chose the right tools; bad ids, empty text and missing notes return fixable errors |
| Security and tenant isolation | 9.5 | No secrets in the repo; delete is labelled destructive, so both apps asked first; inputs are strict; a note's text is labelled as data. No sign-in until step 4 (see below) |
| Clarity of the code | 9.5 | Each tool reads top to bottom, comments explain why, and `bad-design/` shows what each rule prevents |

## What I learned

The model chooses a tool based on its name and the description we write. The clearer the description, the easier it is for the model to choose the right tool, and the better the results.

`get_note` needs an id, and when we create a tool we can validate that id in its input. The id is unique, and we can't fetch a note by a name, because there may be more than one note with the same name (I ended up with two Lahore Traders notes).

If we leave a badly designed tool, or don't use clear names, we get unexpected results. For example, if the get note tool is just called `note`, the model is confused about whether it gets a note or does something else.

We can't store notes in the Worker's memory, because once the Worker finishes, all its memory is gone. So we store them in Workers KV on Cloudflare, where they persist.

## Still open

- **No sign-in yet:** anyone with the address can read, save or delete notes. That's expected until step 4 adds sign-in, so I only use invented notes.
- **Not tested:** what happens when the KV store itself is down. The tools return a "try again" error for it, but it can't be simulated locally.
- **Prompt 4 in Claude:** Claude answered from the list it already had instead of calling `get_note`, because the short note fit in the list's preview. That is efficient, not a wrong choice; a long note would need `get_note`.
