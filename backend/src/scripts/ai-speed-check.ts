/**
 * Times Maisy's chat and plant scan without touching the app's data.
 * Runs the same AI and knowledge-search code as the endpoints, but saves nothing
 * (no chat messages, no scans, no quota use). Uses some Gemini quota.
 *
 *   npx tsx src/scripts/ai-speed-check.ts                       chat only
 *   npx tsx src/scripts/ai-speed-check.ts --photos <folder>     chat + scan
 *   options: --max-side N      resize photos first (default 1024 like the app; 1600 with --old)
 *            --old            roughly the scan settings before the speed work
 *            --rounds N       scan every photo N times (round 2 shows remembered advice)
 *            --scan-only       skip the chat questions
 */
import "dotenv/config";
import { readdirSync, readFileSync } from "fs";
import { extname, join } from "path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import prisma from "../config/prisma";
import { RagService } from "../services/rag.service";
import { generateWithFallback } from "../lib/gemini";
import { buildChatPrompt, CHAT_MAX_OUTPUT_TOKENS, groundAnswer, pickChatChunks } from "../lib/chatGrounding";
import { DIAGNOSIS_PROMPT, diagnosePhoto, type PhotoDiagnosis } from "../lib/scanDiagnosis";
import { clearAdviceCache } from "../lib/scanAdviceCache";
import { groundScanAdvice } from "../lib/scanGrounding";

const QUESTIONS = [
  "Ano ang gagawin kapag may uod o butas sa dahon ng mais?",
  "Kailan dapat maglagay ng abono sa mais?",
  "Paano malalaman kung handa nang anihin ang mais?",
  "Bakit naninilaw ang dahon ng mais ko?",
  "Ano ang fall armyworm at paano ito maiiwasan?",
  "Gaano kadalas dapat diligan ang mais kapag tag-init?",
];

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const secs = (ms: number) => (ms / 1000).toFixed(1).padStart(5) + "s";

function summary(label: string, totals: number[]) {
  if (totals.length === 0) return;
  const sorted = [...totals].sort((a, b) => a - b);
  const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
  console.log(
    `\n${label}: average ${secs(avg)}, fastest ${secs(sorted[0]!)}, slowest ${secs(sorted[sorted.length - 1]!)} (${totals.length} runs)`,
  );
}

async function timeChat() {
  console.log("\n=== CHAT ===  (search = embedding + knowledge search, ai = Gemini answer)");
  const totals: number[] = [];
  for (const question of QUESTIONS) {
    const t0 = Date.now();
    let chunks: Awaited<ReturnType<typeof RagService.retrieveRelevantChunks>> = [];
    try {
      chunks = pickChatChunks(await RagService.retrieveRelevantChunks(question, 4));
    } catch (error) {
      // The chat endpoint also carries on without passages when the search fails.
      console.log(`  search failed after ${secs(Date.now() - t0)}: ${(error as Error).message.split("\n").pop()}`);
    }
    const t1 = Date.now();
    try {
      const prompt = buildChatPrompt({ chunks, farmText: "", historyText: "", question, language: "filipino" });
      const result = await generateWithFallback({ contents: prompt, config: { maxOutputTokens: CHAT_MAX_OUTPUT_TOKENS } });
      const grounded = groundAnswer(result.text, chunks);
      const t2 = Date.now();
      totals.push(t2 - t0);
      console.log(
        `${secs(t2 - t0)} total | search ${secs(t1 - t0)} | ai ${secs(t2 - t1)} | ${result.model} | ` +
          `${result.text.length} chars | proof ${grounded.grounding ?? "-"} | ${question}`,
      );
    } catch (error) {
      console.log(`FAILED after ${secs(Date.now() - t0)} | ${question} | ${(error as Error).message}`);
    }
  }
  summary("Chat", totals);
}

async function loadPhoto(path: string, maxSide: number): Promise<Buffer> {
  const img = await loadImage(readFileSync(path));
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const canvas = createCanvas(Math.round(img.width * scale), Math.round(img.height * scale));
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toBuffer("image/jpeg", 82);
}

/**
 * Close to the scan before the speed work: the model's normal thinking, no JSON
 * mode, no remembered advice. (The advice call itself still uses the new settings.)
 */
async function oldDiagnosis(image: Buffer): Promise<PhotoDiagnosis> {
  const result = await generateWithFallback({
    contents: [DIAGNOSIS_PROMPT, { inlineData: { data: image.toString("base64"), mimeType: "image/jpeg" } }],
    config: { thinkingConfig: {} },
  });
  return JSON.parse(result.text.replace(/```json|```/g, "").trim() || "{}") as PhotoDiagnosis;
}

async function timeScan(folder: string, maxSide: number, old: boolean, rounds: number) {
  console.log(
    `\n=== SCAN${old ? " (OLD settings)" : ""} ===  (photos resized to ${maxSide}px; photo = diagnosis, advice = DA advice)`,
  );
  const files = readdirSync(folder).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(extname(f)));
  const totals: number[] = [];
  for (let round = 1; round <= rounds; round++) for (const file of files) {
    const image = await loadPhoto(join(folder, file), maxSide);
    const t0 = Date.now();
    try {
      if (old) clearAdviceCache();
      const d = old ? await oldDiagnosis(image) : await diagnosePhoto(image, "image/jpeg");
      const t1 = Date.now();
      // The endpoint now stops here for a photo that is not corn.
      const advice =
        !old && d.isCornPlant === false
          ? { grounded: false }
          : await groundScanAdvice(d);
      const t2 = Date.now();
      totals.push(t2 - t0);
      console.log(
        `${secs(t2 - t0)} total | photo ${secs(t1 - t0)} | advice ${secs(t2 - t1)} | ${Math.round(image.length / 1024)} KB | ` +
          `corn=${d.isCornPlant} | ${d.diseaseDetected ?? "?"} | grounded=${advice.grounded} | round ${round} | ${file}`,
      );
    } catch (error) {
      console.log(`FAILED after ${secs(Date.now() - t0)} | ${file} | ${(error as Error).message}`);
    }
  }
  summary("Scan", totals);
}

async function main() {
  if (!process.argv.includes("--scan-only")) await timeChat();
  const photos = arg("--photos");
  const old = process.argv.includes("--old");
  if (photos) {
    await timeScan(photos, Number(arg("--max-side") ?? (old ? 1600 : 1024)), old, Number(arg("--rounds") ?? 1));
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
