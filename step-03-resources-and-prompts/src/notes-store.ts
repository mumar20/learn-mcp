import { env } from "cloudflare:workers";

// Where the notes live. Workers KV is shared by every copy of the Worker, so
// a note saved by one copy can be read by any other. The Worker's own memory
// is not: Cloudflare runs many copies and starts and stops them freely, so a
// note kept in a variable would vanish or be seen by only one copy.
//
// Layout:
//   key       note:<id>                         one key per note
//   value     the whole note, as JSON
//   metadata  { account, preview, createdAt, tag }   small summary stored with the key
//
// The metadata comes back with KV's list call, so list_notes can show every
// note's summary from ONE list request instead of reading each note.

export type Note = {
  id: string;
  account: string;
  text: string;
  createdAt: string; // ISO 8601, UTC
  tag?: string; // one lowercase word, for example pricing
};

export type NoteSummary = {
  id: string;
  account: string;
  preview: string; // the start of the note's text
  createdAt: string;
  tag?: string;
};

type NoteMetadata = Omit<NoteSummary, "id">;

const KEY_PREFIX = "note:";
const PREVIEW_LENGTH = 80;

// Ids look like n_1a2b3c4d5e6f. The server makes them; the model never invents one.
export const NOTE_ID_PATTERN = /^n_[a-f0-9]{12}$/;

function newNoteId(): string {
  return `n_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
}

export async function createNote(account: string, text: string, tag?: string): Promise<Note> {
  const note: Note = { id: newNoteId(), account, text, createdAt: new Date().toISOString(), tag };
  const metadata: NoteMetadata = {
    account: note.account,
    preview: note.text.slice(0, PREVIEW_LENGTH),
    createdAt: note.createdAt,
    tag: note.tag,
  };
  await env.NOTES.put(KEY_PREFIX + note.id, JSON.stringify(note), { metadata });
  return note;
}

export async function getNote(id: string): Promise<Note | null> {
  return env.NOTES.get<Note>(KEY_PREFIX + id, "json");
}

export async function deleteNote(id: string): Promise<Note | null> {
  const note = await getNote(id);
  if (!note) return null;
  await env.NOTES.delete(KEY_PREFIX + id);
  return note;
}

// Returns the newest notes first, optionally only those whose account name
// contains `account` (ignoring case) or that carry `tag`, plus how many
// matched in total.
// One KV list call returns up to 1,000 keys, which is plenty for this demo;
// business data moves to Postgres in step 5.
export async function listNotes(
  filter: { account?: string; tag?: string },
  limit: number,
): Promise<{ notes: NoteSummary[]; total: number }> {
  const listed = await env.NOTES.list<NoteMetadata>({ prefix: KEY_PREFIX });
  const needle = filter.account?.toLowerCase();

  const matching = listed.keys
    .filter((key) => key.metadata !== undefined)
    .map((key) => ({ id: key.name.slice(KEY_PREFIX.length), ...key.metadata! }))
    .filter((note) => !needle || note.account.toLowerCase().includes(needle))
    .filter((note) => !filter.tag || note.tag === filter.tag)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { notes: matching.slice(0, limit), total: matching.length };
}
