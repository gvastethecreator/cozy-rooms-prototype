// Shared by the Worker and the web: how an attachment is previewed, and the summary the room puts together by itself.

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
  messages: { author: { id: string; name: string }; text: string; system?: true }[];
  polls: { question: string; options: string[]; votes: number[]; open: boolean }[];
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

/** «Winner: «Pizza» (3 of 4 votes)», «Tie: «A», «B»», «No votes» or, while open, «Open: 2 votes». */
export function pollResultText(p: { options: string[]; votes: number[]; open: boolean }) {
  const voters = p.votes.reduce((a, b) => a + b, 0);
  if (p.open) return `Open: ${voters} vote${voters === 1 ? "" : "s"}`;
  const max = Math.max(...p.votes);
  const top = p.options.filter((_, i) => p.votes[i] === max && max > 0);
  return !top.length ? "No votes" : top.length > 1 ? `Tie: ${top.map((o) => `«${o}»`).join(", ")}` : `Winner: «${top[0]}» (${max} of ${voters} votes)`;
}

export const duration = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : minutes < 48 * 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${Math.floor(minutes / 1440)} days ${Math.floor(minutes / 60) % 24} h`;

export const megabytes = (b: number) => (b < 1024 * 1024 ? `${Math.ceil(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

/** The top of `history.md`: the summary text (if any) and the automatic data. `date` formats a time. */
export function summaryMd(v: StatsInput & { summary: Summary | null }, date: (t: number) => string) {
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
  ].join("\n");
}
