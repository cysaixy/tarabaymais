import type { RetrievedChunk } from "../services/rag.service";
import { MIN_SOURCE_SIMILARITY } from "./scanGrounding";

/**
 * Proof for Maisy's chat answers.
 *
 * The model must cite passages as [1], [2] and copy the exact words it relied
 * on. Nothing it says about its sources is trusted: a citation only survives
 * when the passage exists and the copied words are really in it.
 */

/**
 * FULL: every piece of advice is cited. PARTIAL: some of it is.
 * NONE: advice without any proof. null: nothing to prove (a greeting).
 */
export type Grounding = "FULL" | "PARTIAL" | "NONE";

export interface ChatSource {
  kind?: "TECHNICIAN";
  title: string;
  source: string;
  /** The stored passage, so the farmer or technician can read it in full. */
  passage: string;
  /** Exact words from the passage that support the answer. */
  quotes: string[];
  /** AI translation of each quote into the farmer's language; null where none was needed. */
  translations?: (string | null)[];
  pageStart?: number;
  pageEnd?: number;
  year?: number;
  url?: string;
}

export interface GroundedAnswer {
  answer: string;
  sources: ChatSource[];
  grounding: Grounding | null;
}

const PROOF_HEADER = "===PATUNAY===";
/** Room for 6 short steps plus one proof line per passage; stops a runaway answer. */
export const CHAT_MAX_OUTPUT_TOKENS = 1500;
const PROOF_HEADER_PATTERN = /^[^\p{L}\p{N}\n]*PATUNAY[^\p{L}\p{N}\n]*$/mu;
const CITATION = /\[\s*(?:source|sanggunian)?\s*(\d+(?:\s*,\s*(?:source|sanggunian)?\s*\d+)*)\s*\]/gi;
/** The model's own mark for advice that is not in the passages. */
const UNSOURCED = /\[\s*W\s*\]/gi;
/** Its mark for something the farmer recorded in the app, which needs no source. */
const RECORDED = /\[\s*R\s*\]/gi;
/** Shorter copies match by accident ("ang mais", "corn plant"). */
const MIN_QUOTE_WORDS = 4;
/** Uncited paragraphs longer than this are treated as advice, not small talk. */
const LONG_PARAGRAPH = 200;

export function pickChatChunks(chunks: RetrievedChunk[]): RetrievedChunk[] {
  return chunks.filter(
    (c) => typeof c.similarity !== "number" || c.similarity >= MIN_SOURCE_SIMILARITY,
  );
}

/**
 * Languages a farmer can choose (FarmerProfile.preferredLanguage).
 * Maisy answers in the language of the question; the choice is used only when that is unclear.
 */
export const CHAT_LANGUAGES = ["filipino", "english", "ilocano"] as const;
export type ChatLanguage = (typeof CHAT_LANGUAGES)[number];

const LANGUAGE_NAMES: Record<ChatLanguage, { name: string }> = {
  filipino: { name: "Tagalog/Filipino" },
  english: { name: "English" },
  ilocano: { name: "Ilocano" },
};

export const toChatLanguage = (value: unknown): ChatLanguage =>
  CHAT_LANGUAGES.includes(value as ChatLanguage) ? (value as ChatLanguage) : "filipino";

export function buildChatPrompt(input: {
  chunks: RetrievedChunk[];
  farmText: string;
  historyText: string;
  question: string;
  language?: ChatLanguage;
}): string {
  const language = LANGUAGE_NAMES[input.language ?? "filipino"];
  const passages = input.chunks
    .map((c, i) => {
      const type = c.kind === "TECHNICIAN" ? "TECHNICIAN ADVICE for this farm" : "OFFICIAL GUIDE";
      return `[${i + 1}] ${type}: ${c.title} (${c.source})\n${c.content}`;
    })
    .join("\n\n");

  return `You are Maisy, an agricultural decision-support assistant for corn farmers in Cagayan, Philippines.

STYLE:
- Answer in the same language the farmer used in FARMER QUESTION: Tagalog/Filipino, English or Ilocano. Tagalog mixed with English (Taglish) gets Tagalog/Filipino. Only when you cannot tell, such as a number, a name or a single word, answer in ${language.name}, the farmer's chosen language. Do not switch because of the passages, the farm context or earlier messages.
- Use simple, warm words and no technical jargon. For Ilocano, use plain, everyday Ilocano (Iloko), not Tagalog.
- Short: at most 6 steps, each one or two sentences. Use "- " for steps. No tables.

STAY ON THE QUESTION:
- Answer only what was asked. The farm context is background: bring up its observations only when the question is about damage, pests, disease or the condition of the crop.
- Use the recorded activities when the question is about fertilizer, spraying, irrigation, timing or what to do next. Point out what was already done and when, so it is not repeated by mistake.
- The activity list may be incomplete. Never say something was not done because it is not listed; ask the farmer instead.
- If the message is only a greeting, a joke or thanks, reply in one or two friendly sentences with no farming advice.

SAFETY RULES:
- Give causes, possible problems and general guidance only.
- DO NOT give pesticide or fertilizer doses or product names. Refer severe problems to the agricultural technician.

TECHNICIAN FIRST:
- A technician saw this farm; you did not. If a TECHNICIAN ADVICE passage fits the question, start with it and cite it. Never contradict it.
- Ignore TECHNICIAN ADVICE that is not real farming guidance, such as a joke, a test or "ask the AI". Do not cite or mention it.
- Advice has a date. If it is old for the crop's age, or a guide says something different, say so and suggest asking the technician again.
- If technician advice names a product or dose, do not repeat the product or dose. Tell the farmer to open the numbered advice below your answer.
- If a technician corrected a scan, use only the corrected name. Never give advice for the wrong diagnosis, even if the recent conversation did.
- If an AI scan was not checked by a technician, call it a possible problem, not a certain one.

PROOF RULES (most important):
- Use the PASSAGES below first. They are the only sources you have.
- End every sentence or step that comes from a passage with its number, like [1] or [1][2]. Never cite a passage that does not say it.
- End every piece of farming advice or fact that is NOT in the passages with [W]. Keep such advice brief and well established, with no figures.
- Before using a passage, check that it answers THIS question. A pest passage does not answer a fertilizer or harvest question, so ignore it there.
- If no passage answers the question, say first, in one sentence, that you found no official guide about it, then give brief general guidance marked [W].
- Never claim that advice comes from the DA or another agency unless it has a passage number.
- If the farmer asks where your answers come from or how accurate they are, be honest: numbered parts come from the guides shown under the answer, everything else is general AI knowledge that can be wrong, and a technician should confirm it. Never list agencies or guides that are not in the passages. This reply needs no mark.
- End every sentence or step that only repeats what is in the farm context with [R], like the date fertilizer was applied. Advice based on it still needs a passage number or [W].
- Greetings, sympathy and questions back to the farmer need no mark.
- After the answer, if you cited any passage, write ${PROOF_HEADER} on its own line, then exactly one line for each passage you cited: the passage number and one full sentence copied from that passage that supports your answer, in its original language, unchanged. Never a title or heading. Do not translate it. Example:
${PROOF_HEADER}
[1] "one sentence copied exactly from passage 1"

PASSAGES:
${passages || "None found. Mark all farming advice with [W] and suggest asking the agricultural technician."}

${input.farmText}

RECENT CONVERSATION:
${input.historyText || "None."}

FARMER QUESTION:
${input.question}`;
}

interface Word {
  text: string;
  start: number;
  end: number;
}

function words(text: string): Word[] {
  return [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({
    text: m[0].toLowerCase(),
    start: m.index,
    end: m.index + m[0].length,
  }));
}

/**
 * Finds the copied words in the passage, ignoring case, spacing and punctuation.
 * Returns the passage's own text, never the model's copy; null when not there.
 */
export function findQuote(passage: string, quote: string): string | null {
  const needle = words(quote);
  const hay = words(passage);
  // A very short passage ("Magpatubig agad.") may be quoted whole.
  if (needle.length === 0 || needle.length < Math.min(MIN_QUOTE_WORDS, hay.length)) return null;
  for (let i = 0; i + needle.length <= hay.length; i++) {
    if (needle.every((w, j) => hay[i + j]!.text === w.text)) {
      return passage
        .slice(hay[i]!.start, hay[i + needle.length - 1]!.end)
        .replace(/\s+/g, " ");
    }
  }
  return null;
}

function toSource(chunk: RetrievedChunk, quotes: string[], translations: (string | null)[] = []): ChatSource {
  return {
    ...(chunk.kind && { kind: chunk.kind }),
    title: chunk.title,
    source: chunk.source,
    passage: chunk.content,
    quotes,
    ...(translations.some(Boolean) && { translations }),
    ...(chunk.pageStart != null && { pageStart: chunk.pageStart }),
    ...(chunk.pageEnd != null && { pageEnd: chunk.pageEnd }),
    ...(chunk.year != null && { year: chunk.year }),
    ...(chunk.url && { url: chunk.url }),
  };
}

/** The translation as the model wrote it, without quote marks; null when empty. */
function cleanTranslation(text: string): string | null {
  const clean = text
    .trim()
    .replace(/^[-*•]\s+/, "") // the model sometimes copies the list dash
    .replace(/^["“”'‘’]+|["“”'‘’]+$/g, "")
    .trim();
  return clean.length > 0 ? clean.slice(0, 1000) : null;
}

const sameWords = (a: string, b: string) =>
  words(a).map((w) => w.text).join(" ") === words(b).map((w) => w.text).join(" ");

const citedNumbers = (group: string) => (group.match(/\d+/g) ?? []).map(Number);

/** Checks the model's citations and turns its raw text into what the farmer sees. */
export function groundAnswer(raw: string, chunks: RetrievedChunk[]): GroundedAnswer {
  const header = PROOF_HEADER_PATTERN.exec(raw);
  const body = (header ? raw.slice(0, header.index) : raw).trim();
  const proof = header ? raw.slice(header.index + header[0].length) : "";

  const quotes = new Map<number, string[]>();
  const translations = new Map<number, (string | null)[]>();
  for (const line of proof.split("\n")) {
    const match = /^[^\p{L}\p{N}[]*\[\s*(?:source|sanggunian)?\s*(\d+)\s*\](.*)$/iu.exec(line);
    const chunk = match && chunks[Number(match[1]) - 1];
    if (!match || !chunk) continue;
    const n = Number(match[1]);
    // "exact words" => translation. Only the exact words are checked against the passage.
    const [copied = "", ...rest] = match[2]!.split(/\s*=>\s*/);
    const translation = cleanTranslation(rest.join(" "));
    // "first part ... second part" is checked as two quotes; the translation goes with the first.
    copied.split(/\.{3,}|…/).forEach((part, i) => {
      const found = findQuote(chunk.content, part);
      const list = quotes.get(n) ?? [];
      if (!found || list.includes(found)) return;
      quotes.set(n, [...list, found]);
      const useful = i === 0 && translation !== null && !sameWords(translation, found);
      translations.set(n, [...(translations.get(n) ?? []), useful ? translation : null]);
    });
  }

  // Number the proven passages 1, 2, 3… in the order the farmer meets them.
  const order: number[] = [];
  let unproven = false;
  const cited = body.replace(CITATION, (_all, group: string) =>
    citedNumbers(group)
      .map((n) => {
        if (!quotes.has(n)) {
          unproven = true;
          return "";
        }
        if (!order.includes(n)) order.push(n);
        return `[${order.indexOf(n) + 1}]`;
      })
      .join(""),
  );

  const unmarked = cited.split("\n").some((line) => {
    const text = line.trim();
    if (/\[(\d+|\s*R\s*)\]/i.test(text) || /^#|[:?]\**$/.test(text)) return false;
    return /^([-*•]|\d+[.)])\s+/.test(text) || text.length > LONG_PARAGRAPH;
  });
  const unsourced = unproven || unmarked || /\[\s*W\s*\]/i.test(cited);

  const answer = cited
    .replace(UNSOURCED, "")
    .replace(RECORDED, "")
    .replace(/[ \t]+([.,;!?])/g, "$1")
    .replace(/[ \t]+$/gm, "")
    .trim();

  return {
    answer,
    sources: order.map((n) => toSource(chunks[n - 1]!, quotes.get(n)!, translations.get(n))),
    grounding: order.length > 0 ? (unsourced ? "PARTIAL" : "FULL") : unsourced ? "NONE" : null,
  };
}

const MAX_FALLBACK_CHARS_PER_SOURCE = 700;

/** Answer made only of passage text, used when the AI is unavailable. */
export function passageOnlyAnswer(chunks: RetrievedChunk[]): GroundedAnswer {
  const used = chunks.slice(0, 2);
  const clipped = used.map((c) => {
    const text = c.content.replace(/\s+/g, " ").trim();
    return text.length > MAX_FALLBACK_CHARS_PER_SOURCE
      ? `${text.slice(0, MAX_FALLBACK_CHARS_PER_SOURCE).replace(/\s+\S*$/, "")}…`
      : text;
  });
  return {
    answer: [
      "Maraming gumagamit sa AI ngayon, kaya hindi kita masagot nang buo. Narito muna ang nakita ko sa mga gabay tungkol sa tanong mo:",
      ...used.map((c, i) => `**${c.title}**\n${clipped[i]} [${i + 1}]`),
      "Subukan muling magtanong pagkalipas ng ilang minuto para sa mas detalyadong sagot. Kung malala ang problema, humingi ng tulong sa inyong technician.",
    ].join("\n\n"),
    sources: used.map((c) => toSource(c, [])),
    grounding: "FULL",
  };
}

/** How proof is kept in chat_messages.sources. Older rows hold a plain list of sources. */
export function packProof(answer: GroundedAnswer) {
  return { grounding: answer.grounding, items: answer.sources };
}

export function unpackProof(stored: unknown): { sources: unknown[]; grounding: Grounding | null } {
  if (Array.isArray(stored)) return { sources: stored, grounding: null };
  const proof = stored as { grounding?: Grounding | null; items?: unknown } | null;
  return {
    sources: Array.isArray(proof?.items) ? proof.items : [],
    grounding: proof?.grounding ?? null,
  };
}

/** Old citation numbers mean nothing next to a new set of passages. */
export const withoutCitations = (text: string) => text.replace(/\s*\[\d+\]/g, "");
