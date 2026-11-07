import { expect, it } from "vitest";
import { mentions } from "../src/mentions";

const people = [
  { id: "a", name: "Ana" },
  { id: "l", name: "Ana Lu" },
  { id: "b", name: "Bot 🤖" },
  { id: "c", name: "Cristian's Codex" },
  { id: "d", name: "ana" },
];
const ids = (t: string) => mentions(t, people).map((m) => m.ids.join("+"));

it("resolves names with spaces and emoji without ambiguity", () => {
  expect(ids("@Ana Lu, what do you think?")).toEqual(["l"]);
  expect(ids("@ana, hi")).toEqual(["a+d"]); // the same name twice: both
  expect(ids("@Anabel hi")).toEqual([]);
  expect(ids("mail ana@Ana.com")).toEqual([]);
  expect(ids("@Bot 🤖please and @cristian's codex.")).toEqual(["b", "c"]);
  expect(ids("@@Ana")).toEqual(["a+d"]);
  expect(mentions("hi @Ana Lu", people)[0]).toMatchObject({ start: 3, end: 10 });
});
