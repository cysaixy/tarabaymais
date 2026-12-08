import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildChatPrompt,
  findQuote,
  groundAnswer,
  packProof,
  passageOnlyAnswer,
  pickChatChunks,
  toChatLanguage,
  unpackProof,
  withoutCitations,
} from "./chatGrounding";

const chunk = (title: string, content: string, similarity = 0.7) => ({
  id: title,
  title,
  source: "DA: Fall Armyworm in Corn",
  content,
  similarity,
});
const chunks = [
  chunk("Overview", "Larvae feed on corn plant parts, which damages the crop."),
  chunk("IPM", "- Hand control: farmers can crush visible\negg masses by hand.\n- Scout the field regularly."),
];
const PROOF_2 = '\n===PATUNAY===\n[2] "farmers can crush visible egg masses by hand"';

test("a quote must really be in the passage, and the passage's own text is returned", () => {
  assert.equal(
    findQuote(chunks[1]!.content, "“FARMERS can crush visible egg masses by hand.”"),
    "farmers can crush visible egg masses by hand",
  );
  assert.equal(findQuote(chunks[1]!.content, "farmers should spray the egg masses"), null);
  assert.equal(findQuote(chunks[1]!.content, "egg masses"), null); // too short to prove anything
  assert.equal(findQuote("It takes 17 days to emerge", "It takes 7 days to emerge"), null);
});

test("proven citations are kept and renumbered", () => {
  const out = groundAnswer(
    `Narito ang gagawin:\n- Durugin ang mga itlog. [2]\n- Kumakain ng dahon ang uod [Source 1].\n${PROOF_2}\n- [1] "Larvae feed on corn plant parts"`,
    chunks,
  );
  assert.equal(
    out.answer,
    "Narito ang gagawin:\n- Durugin ang mga itlog. [1]\n- Kumakain ng dahon ang uod [2].",
  );
  assert.deepEqual(out.sources.map((s) => s.title), ["IPM", "Overview"]);
  assert.deepEqual(out.sources[0]!.quotes, ["farmers can crush visible egg masses by hand"]);
  assert.equal(out.grounding, "FULL");
});

test("invented sources and invented quotes are removed", () => {
  const out = groundAnswer(
    '- Mag-spray araw-araw. [1]\n- Magdagdag ng abono. [9]\n===PATUNAY===\n[1] "spray the crop every single day"\n[9] "add more fertilizer to it"',
    chunks,
  );
  assert.equal(out.answer, "- Mag-spray araw-araw.\n- Magdagdag ng abono.");
  assert.deepEqual(out.sources, []);
  assert.equal(out.grounding, "NONE");
});

test("advice without a source makes the answer partial", () => {
  assert.equal(groundAnswer(`- Durugin ang itlog. [2]\n- Diligan. [W]${PROOF_2}`, chunks).grounding, "PARTIAL");
  assert.equal(groundAnswer(`- Durugin ang itlog. [2]\n- Diligan.${PROOF_2}`, chunks).grounding, "PARTIAL");
  assert.equal(groundAnswer(`- Durugin ang itlog. [2][9]${PROOF_2}`, chunks).grounding, "PARTIAL");
});

test("small talk gets no label, unmarked advice does", () => {
  assert.equal(groundAnswer("Magandang araw po! Ano ang maitutulong ko?", []).grounding, null);
  assert.equal(groundAnswer("Diligan ang tanim. [W]", []).grounding, "NONE");
  assert.equal(groundAnswer("Diligan ang tanim. [W]", []).answer, "Diligan ang tanim.");
  assert.equal(groundAnswer("Ang mais ay ".repeat(30), []).grounding, "NONE");
});

test("loose matches are not offered as sources", () => {
  const picked = pickChatChunks([chunk("a", "", 0.6), chunk("b", "", 0.48)]);
  assert.deepEqual(picked.map((c) => c.title), ["a"]);
});

test("the answer used when the AI is busy shows its passages", () => {
  const out = passageOnlyAnswer(chunks);
  assert.match(out.answer, /\[1\][\s\S]*\[2\]/);
  assert.equal(out.sources.length, 2);
  assert.equal(out.grounding, "FULL");
});

test("saved proof can be read back, including older rows", () => {
  const out = passageOnlyAnswer(chunks);
  assert.deepEqual(unpackProof(packProof(out)), { sources: out.sources, grounding: "FULL" });
  assert.deepEqual(unpackProof([{ title: "a" }]), { sources: [{ title: "a" }], grounding: null });
  assert.deepEqual(unpackProof(null), { sources: [], grounding: null });
  assert.equal(withoutCitations("Durugin ang itlog. [1][2]"), "Durugin ang itlog.");
});

test("each quote can carry a translation; only the copied words are checked", () => {
  const chunks = [
    { id: "a", title: "FAW", source: "DA", similarity: 0.9, content: "Farmers can crush visible egg masses by hand. Scout twice a week." },
  ];
  const raw = `- Durugin ang mga itlog. [1]\n===PATUNAY===\n[1] "farmers can crush visible egg masses by hand" => - "Maaaring durugin ng magsasaka ang mga itlog gamit ang kamay"\n[1] "Scout twice a week" => Scout twice a week`;
  const out = groundAnswer(raw, chunks as never);
  assert.deepEqual(out.sources[0]!.quotes, ["Farmers can crush visible egg masses by hand", "Scout twice a week"]);
  assert.deepEqual(out.sources[0]!.translations, ["Maaaring durugin ng magsasaka ang mga itlog gamit ang kamay", null]);

  const fake = groundAnswer(`- Durugin. [1]\n===PATUNAY===\n[1] "Spray daily with insecticide" => "Mag-spray araw-araw"`, chunks as never);
  assert.equal(fake.sources.length, 0);
  const plain = groundAnswer(`- Durugin. [1]\n===PATUNAY===\n[1] "crush visible egg masses by hand"`, chunks as never);
  assert.equal("translations" in plain.sources[0]!, false);
});

test("Maisy answers in the question's language, with the chosen one as backup", () => {
  const prompt = (language?: "filipino" | "english" | "ilocano") =>
    buildChatPrompt({ chunks: [], farmText: "", historyText: "", question: "q", ...(language && { language }) });
  // The language the farmer typed in wins.
  assert.match(prompt("english"), /Answer in the same language the farmer used in FARMER QUESTION/);
  assert.match(prompt("english"), /Taglish\) gets Tagalog\/Filipino/);
  assert.doesNotMatch(prompt("english"), /even if the farmer writes in another language/);
  // The chosen language only fills in when the question's language is unclear.
  assert.match(prompt("ilocano"), /cannot tell[^\n]*answer in Ilocano, the farmer's chosen language/);
  assert.match(prompt("english"), /cannot tell[^\n]*answer in English, the farmer's chosen language/);
  assert.match(prompt(), /cannot tell[^\n]*answer in Tagalog\/Filipino, the farmer's chosen language/);
  // Proof lines are quotes only: no translation, one line per cited passage.
  assert.match(prompt("english"), /Do not translate it/);
  assert.doesNotMatch(prompt("english"), /=>/);
  assert.equal(toChatLanguage("ilocano"), "ilocano");
  assert.equal(toChatLanguage("klingon"), "filipino");
});
