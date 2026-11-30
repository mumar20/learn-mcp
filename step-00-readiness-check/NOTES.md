# Step 00 notes: readiness check

Date: 30 November 2026

## Tool versions

| Tool | Version | Meets the bootcamp's requirement? |
| --- | --- | --- |
| Node.js | v24.10.0 | Yes for Step 00 (24 or later). Not enough for the MCP Inspector in Step 01, which asks for 24.22.1 or later, so update before Step 01. |
| npm | 11.6.1 | Yes |
| git | 2.47.1 | Yes |
| Wrangler (`npx wrangler --version`) | 4.169.1 | Yes |
| GitHub Desktop | not installed yet | No. Install and sign in before committing this file. |

## Bundled skills seen in this folder

- `build-mcp-server`: the starting point; deployment model, tool design, auth.
- `build-mcp-app`: interactive screens that render inside the chat.
- `build-mcpb`: packaging a local server as an installable bundle; rarely needed here.

## The seven checks

| Check | Passed? | What I read |
| --- | --- | --- |
| 1. Git and GitHub | Yes. I have run team repos for years: inviting collaborators, cloning, committing and pushing. Still to do: the same in GitHub Desktop, with a tag. | Nothing needed |
| 2. The terminal | Yes. I run commands and CLI tools daily. A value set in one terminal window is gone in a new window, because it belongs to that window's session only. | Nothing needed |
| 3. Reading TypeScript | Yes. Read `checkStock` correctly: a quantity of 2.5 is refused with the "positive whole quantity" message; `await` waits for the request to finish; a 404 gives "Stock service answered 404". | Nothing needed |
| 4. HTTP, JSON and APIs | Yes. 404 for something not found, 200 for success, and `Authorization: Bearer` carries the token a server issues after sign-in so it can be sent with each protected request. | Nothing needed |
| 5. SQL basics | Yes, with a gap. Got the right answer (Karachi Foods, 500) but partly by reasoning it out. Went through the order a query runs in: join, filter, group, then add up. | Worth reading before Step 05: book lesson 19.3, the join and group-by blocks |
| 6. Keeping secrets safe | Yes, with one correction. Keys go in a local env file that git ignores (here `.dev.vars`) and, when deployed, in the host's secret settings (here `wrangler secret put`). Corrected: if a real key is pushed, the first move is to rotate it (make a new key, revoke the old one), not to clean the git history. | Step 00 page, check 6 answer; GitHub's guide on removing sensitive data |
| 7. Working with Claude | Yes. I read what is proposed, I can refuse any command or run it myself, and I do the commit, tag and push so that a person has read every change before it reaches GitHub. Working in the Code tab, not a Claude project. | Nothing needed |

## Setup notes

- Working in the Code tab of Claude Desktop with the repo root open, as the bootcamp's fallback to a Claude project.
- Rule for every step: Claude never commits or pushes. I read the changes, then commit, tag and push myself.
