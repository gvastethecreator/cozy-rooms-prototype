// @mentions, shared by the Worker (agent reads, push) and the web (highlight, notifications). No imports.

/** A letter, digit or underscore: an @ right after one is an email, and a name must not run into one. */
const WORD = /[\p{L}\p{N}_]/u;

export type Mention = { start: number; end: number; ids: string[] };

/**
 * The @mentions in a text. Names may hold spaces and emoji, so each @ takes the longest participant name that follows it,
 * case-insensitive, and the name must end where a word ends: with participants «Ana» and «Ana Lu», «@Ana Lu» names Ana Lu,
 * «@Ana, hi» names Ana and «@Anabel» names nobody. Two participants with the same name are both named.
 * `start`..`end` covers the @ and the name, in UTF-16 units, for highlighting.
 */
export function mentions(text: string, people: { id: string; name: string }[]): Mention[] {
  const byLength = people.filter((p) => p.name).sort((a, b) => b.name.length - a.name.length);
  const found: Mention[] = [];
  for (let at = text.indexOf("@"); at >= 0; at = text.indexOf("@", at + 1)) {
    if (at > 0 && WORD.test(text[at - 1])) continue;
    const match = byLength.find((p) => {
      const end = at + 1 + p.name.length;
      return text.slice(at + 1, end).toLowerCase() === p.name.toLowerCase() && !(end < text.length && WORD.test(text[end]) && WORD.test(text[end - 1]));
    });
    if (!match) continue;
    const name = match.name.toLowerCase();
    const end = at + 1 + match.name.length;
    found.push({ start: at, end, ids: byLength.filter((p) => p.name.toLowerCase() === name).map((p) => p.id) });
    at = end - 1;
  }
  return found;
}

export const mentionsOf = (text: string, people: { id: string; name: string }[], id: string) => mentions(text, people).some((m) => m.ids.includes(id));
