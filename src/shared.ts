// Shared by the Worker and the web: how an attachment is previewed, and the summary the room puts together by itself.
import type { Scene } from "./scenes";

/** What the room is for. It picks the default scene, the tools the web shows and the camera's tone. Old rooms are hangouts. */
export type Template = "work" | "game" | "hangout";
/** `purpose` and `brings`: the two lines of its card when creating a room. */
export const TEMPLATES: Record<Template, { name: string; purpose: string; brings: string; scene: Scene }> = {
  work: { name: "Work", purpose: "Reviews, planning and decisions", brings: "Decisions and tasks · diagrams · colored code", scene: "meeting-room" },
  game: { name: "Game", purpose: "Tabletop play, like a D&D session", brings: "Dice · a game master · character sheets", scene: "tavern" },
  hangout: { name: "Hangout", purpose: "Just talk, at your own pace", brings: "Polls · a summary · cozy rooms", scene: "living-room" },
};
export const TEMPLATE_IDS = Object.keys(TEMPLATES) as Template[];
export const isTemplate = (t: unknown): t is Template => typeof t === "string" && TEMPLATE_IDS.includes(t as Template);

/** A message marked as a decision or a task (`todo`). `owner`: from «TODO @name:». `done`: who closed the task and when. */
export type MarkKind = "decision" | "todo";
export type Mark = { n: number; kind: MarkKind; owner?: string; by: string; at: number; done?: { by: string; at: number } };

const MARK_HEAD = /^\s*(?:\*\*)?(DECISION|TODO)(?:\s+@([^:\n*]{1,60}?))?\s*(?:\*\*)?:(?:\*\*)?/;

/** «DECISION: …», «TODO: …» or «TODO @Ana Lu: …» at the start of a message (bold allowed): the mark it carries, or null. */
export function markOf(text: string): { kind: MarkKind; owner?: string } | null {
  const m = MARK_HEAD.exec(text);
  return m ? { kind: m[1] === "TODO" ? "todo" : "decision", ...(m[2]?.trim() ? { owner: m[2].trim() } : {}) } : null;
}

/** The message text without its «TODO @Ana:» head and before any code block, on one line and cut: what the list shows. */
export function markText(text: string, max = 160) {
  const t = text.replace(MARK_HEAD, "").split("```")[0].replace(/\s+/g, " ").trim() || (text.includes("```") ? "[code]" : "");
  return t.length > max ? `${[...t].slice(0, max - 1).join("")}…` : t;
}

/** The only reactions: a small fixed set, so nobody can put text there. In this order everywhere. */
export const REACTIONS = ["👍", "❤️", "😂", "😮", "🎉", "🤔"] as const;
export type Reaction = (typeof REACTIONS)[number];
/** Per message: each emoji with the ids of who put it, in the order of `REACTIONS`. Only emoji someone put. */
export type Reactions = Partial<Record<Reaction, string[]>>;

/** For searching: lower case and without accents, so «cafe» finds «Café». Same on the Worker and the web. */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** How the web shows an attachment inside the conversation. null: the plain file card. */
export type PreviewKind = "image" | "svg" | "pdf" | "html" | "markdown" | "text" | "audio" | "video";

const BY_EXTENSION: Record<string, PreviewKind> = {
  png: "image", jpg: "image", jpeg: "image", gif: "image", webp: "image", avif: "image",
  svg: "svg", pdf: "pdf", html: "html", htm: "html", md: "markdown", markdown: "markdown",
  mp3: "audio", wav: "audio", ogg: "audio", oga: "audio", m4a: "audio", flac: "audio", mp4: "video", webm: "video", m4v: "video",
};
for (const e of ["txt", "csv", "tsv", "log", "json", "yaml", "yml", "toml", "ini", "xml", "js", "mjs", "ts", "tsx", "jsx", "py", "rb", "go", "rs",
  "java", "kt", "c", "h", "cpp", "hpp", "cs", "php", "sh", "ps1", "sql", "css", "scss", "lua", "swift", "r", "diff", "patch"]) BY_EXTENSION[e] = "text";

/**
 * The extension decides first (a `.ts` file comes as `video/mp2t`, a `.md` often with no type), then the declared type.
 * Both come from the uploader: the preview route serves each kind with its own safe type, never the declared one as is.
 */
export function previewKind(name: string, type: string): PreviewKind | null {
  const ext = /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? "";
  if (BY_EXTENSION[ext]) return BY_EXTENSION[ext];
  const t = type.split(";")[0].trim().toLowerCase();
  if (t === "image/svg+xml") return "svg";
  if (/^image\/(png|jpeg|gif|webp|avif)$/.test(t)) return "image";
  if (t === "application/pdf") return "pdf";
  if (t === "text/html" || t === "application/xhtml+xml") return "html";
  if (t === "text/markdown" || t === "text/x-markdown") return "markdown";
  if (/^(audio|video)\/[a-z0-9.+-]+$/.test(t)) return t.startsWith("audio") ? "audio" : "video";
  if (/^text\/|[/+](json|xml|csv|yaml|javascript)\b/.test(t)) return "text";
  return null;
}

/** The latest summary text, written by a participant or the admin. */
export type Summary = { text: string; by: string; at: number };

type StatsInput = {
  createdAt: number;
  endedAt: number | null;
  messages: { n: number; author: { id: string; name: string }; text: string; system?: true }[];
  polls: { question: string; options: string[]; votes: number[]; open: boolean; voters?: number; multi?: true }[];
  attachments: { size: number }[];
};

/** The data the room puts together by itself: duration, who spoke and how much, polls with their result, files. */
export function roomStats(v: StatsInput, now = Date.now()) {
  const speakers = new Map<string, { name: string; messages: number; words: number }>();
  for (const m of v.messages) {
    if (m.system) continue;
    const s = speakers.get(m.author.id) ?? { name: m.author.name, messages: 0, words: 0 };
    s.messages++;
    s.words += m.text.split(/\s+/).filter(Boolean).length;
    speakers.set(m.author.id, s);
  }
  return {
    minutes: Math.max(0, Math.round(((v.endedAt ?? now) - v.createdAt) / 60_000)),
    messages: [...speakers.values()].reduce((a, s) => a + s.messages, 0),
    speakers: [...speakers.values()].sort((a, b) => b.messages - a.messages),
    polls: v.polls.map((p) => ({ question: p.question, open: p.open, result: pollResultText(p) })),
    files: v.attachments.length,
    bytes: v.attachments.reduce((a, f) => a + f.size, 0),
  };
}

/**
 * «Winner: «Pizza» (3 of 4 votes)», «Tie: «A», «B»», «No votes» or, while open, «Open: 2 votes». With several answers, a
 * person can pick more than one option, so it counts voters: «(3 of 4 voters)».
 */
export function pollResultText(p: { options: string[]; votes: number[]; open: boolean; voters?: number; multi?: true }) {
  const voters = p.voters ?? p.votes.reduce((a, b) => a + b, 0);
  const unit = p.multi ? "voter" : "vote";
  if (p.open) return `Open: ${voters} ${unit}${voters === 1 ? "" : "s"}`;
  const max = Math.max(...p.votes);
  const top = p.options.filter((_, i) => p.votes[i] === max && max > 0);
  return !top.length ? "No votes" : top.length > 1 ? `Tie: ${top.map((o) => `«${o}»`).join(", ")}` : `Winner: «${top[0]}» (${max} of ${voters} ${unit}s)`;
}

/** The reactions line of a message in `history.md`: «Reactions: 👍 2 · 🎉 1». Empty without reactions. */
export const reactionsMd = (r: Reactions | undefined) => {
  const parts = REACTIONS.flatMap((e) => (r?.[e]?.length ? [`${e} ${r[e]!.length}`] : []));
  return parts.length ? `Reactions: ${parts.join(" · ")}` : "";
};

export const duration = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : minutes < 48 * 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${Math.floor(minutes / 1440)} days ${Math.floor(minutes / 60) % 24} h`;

export const megabytes = (b: number) => (b < 1024 * 1024 ? `${Math.ceil(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

/** «## Decisions and tasks» for `history.md`: each with who, when and its message number. Empty without marks. */
export function marksMd(v: { marks?: Mark[]; messages: { n: number; text: string; author: { name: string } }[] }, date: (t: number) => string) {
  if (!v.marks?.length) return [];
  const line = (k: Mark) => {
    const m = v.messages.find((x) => x.n === k.n);
    const who = k.kind === "todo" ? `${k.owner ? `@${k.owner}` : "unassigned"}${k.done ? `, done by ${k.done.by} ${date(k.done.at)}` : ""}` : `${m?.author.name ?? k.by}, ${date(k.at)}`;
    return `- ${k.kind === "todo" ? (k.done ? "[x] " : "[ ] ") : ""}${markText(m?.text ?? "", 300)} (${who}; message ${k.n})`;
  };
  const decisions = v.marks.filter((k) => k.kind === "decision"), todos = v.marks.filter((k) => k.kind === "todo");
  return ["## Decisions and tasks", "", ...(decisions.length ? ["Decisions:", "", ...decisions.map(line), ""] : []), ...(todos.length ? ["Tasks:", "", ...todos.map(line), ""] : [])];
}

/** The top of `history.md`: the summary text (if any), the automatic data and the decisions and tasks. `date` formats a time. */
export function summaryMd(v: StatsInput & { summary: Summary | null; marks?: Mark[] }, date: (t: number) => string) {
  const s = roomStats(v);
  return [
    ...(v.summary ? ["## Summary", "", v.summary.text, "", `_Written by ${v.summary.by} · ${date(v.summary.at)}_`, ""] : []),
    "## At a glance",
    "",
    `- Duration: ${duration(s.minutes)}, from ${date(v.createdAt)}${v.endedAt ? ` to ${date(v.endedAt)}` : ""}`,
    `- Messages: ${s.messages}${s.speakers.length ? `. ${s.speakers.map((p) => `${p.name} ${p.messages} (${p.words} word${p.words === 1 ? "" : "s"})`).join("; ")}` : ""}`,
    ...(s.polls.length ? [`- Polls: ${s.polls.map((p) => `«${p.question}»: ${p.result}`).join("; ")}`] : []),
    `- Files: ${s.files}${s.files ? `, ${megabytes(s.bytes)}` : ""}`,
    "",
    ...marksMd(v, date),
  ].join("\n");
}

/** The quote line of a reply in `history.md`: «↪ #12 · Ana: «First words…»». Empty when it is not a reply. */
export function replyMd(m: { replyTo?: number }, messages: { n: number; author: { name: string }; text: string }[]) {
  if (!m.replyTo) return "";
  const q = messages.find((x) => x.n === m.replyTo);
  return q ? `↪ #${q.n} · ${q.author.name}: «${markText(q.text, 80)}»` : `↪ #${m.replyTo}`;
}
