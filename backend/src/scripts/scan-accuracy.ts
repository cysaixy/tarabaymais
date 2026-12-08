/**
 * Measures how often the AI scanner names the right problem.
 *
 * Put labelled photos in one folder per true answer; the folder name is the label:
 *
 *   picture-test/accuracy/
 *     Fall Armyworm/          photo1.jpg, photo2.jpg …
 *     Northern Leaf Blight/   …
 *     Healthy/                healthy corn
 *     Not Corn/               faces, other plants, objects
 *
 *   npx tsx src/scripts/scan-accuracy.ts --photos <folder>
 *   options: --repeat 2   scan every photo twice, to check the AI gives the same answer
 *            --prompt v1  compare with the first prompt (DIAGNOSIS_PROMPT_V1) instead of the app's
 *            --thinking LOW  try a different thinking level (MINIMAL, LOW, MEDIUM)
 *            --out <file> where to write the report (default: <folder>/scan-accuracy-report[-variant].md)
 *
 * Uses the same diagnosis code as the app (src/lib/scanDiagnosis.ts) on 1024px photos,
 * like the app sends. Saves nothing to the database. Uses Gemini quota: one call per
 * photo per repeat.
 */
import "dotenv/config";
import { readdirSync, statSync, writeFileSync } from "fs";
import { extname, join } from "path";
import { DIAGNOSIS_PROMPT_V1, diagnosePhoto, type PhotoDiagnosis } from "../lib/scanDiagnosis";
import { confidenceLevel, type ConfidenceLevel } from "../lib/scanGrounding";
import { loadPhoto } from "./lib/photo";
import { canonical, isHealthyLabel, isNotCornLabel, sameProblem } from "./lib/labelMatch";

const PHOTO = /\.(jpe?g|png|webp|avif)$/i;


// ── One photo ─────────────────────────────────────────────────────────────────

interface Result {
  label: string;
  file: string;
  answers: string[];
  correct: boolean;
  /** The right answer was the diagnosis or one of the lookalikes. */
  inTop3: boolean;
  consistent: boolean;
  level: ConfidenceLevel;
  seconds: number;
  error?: string;
}

function answerOf(d: PhotoDiagnosis): string {
  if (d.isCornPlant === false) return "Not corn";
  return d.diseaseDetected?.trim() || "?";
}

function isCorrect(label: string, d: PhotoDiagnosis): boolean {
  if (isNotCornLabel(label)) return d.isCornPlant === false;
  if (d.isCornPlant === false) return false;
  return sameProblem(label, d.diseaseDetected);
}

/** Prompt and thinking level under test (--prompt v1, --thinking LOW); empty = what the app uses. */
let settings: Parameters<typeof diagnosePhoto>[2] = {};
let variantName = "app settings";

async function scanPhoto(label: string, path: string, file: string, repeat: number): Promise<Result> {
  const image = await loadPhoto(path, 1024);
  const runs: PhotoDiagnosis[] = [];
  const started = Date.now();
  try {
    for (let i = 0; i < repeat; i++) {
      try {
        runs.push(await diagnosePhoto(image, "image/jpeg", settings));
      } catch {
        // Gemini busy for a moment: one more try, so a busy minute does not count as a wrong answer.
        await new Promise((resolve) => setTimeout(resolve, 5000));
        runs.push(await diagnosePhoto(image, "image/jpeg", settings));
      }
    }
  } catch (error) {
    return {
      label, file, answers: [], correct: false, inTop3: false, consistent: false, level: "LOW",
      seconds: (Date.now() - started) / 1000, error: (error as Error).message.slice(0, 120),
    };
  }
  const first = runs[0]!;
  const lookalikes = Array.isArray(first.possibleLookalikes)
    ? first.possibleLookalikes.filter((x): x is string => typeof x === "string")
    : [];
  const correct = isCorrect(label, first);
  const answers = runs.map(answerOf);
  return {
    label,
    file,
    answers,
    correct,
    inTop3: correct || (!isNotCornLabel(label) && lookalikes.some((l) => sameProblem(label, l))),
    consistent: answers.every((a) => canonical(a) === canonical(answers[0]!)),
    level: confidenceLevel(first.confidence),
    seconds: (Date.now() - started) / 1000 / repeat,
  };
}

// ── Report ────────────────────────────────────────────────────────────────────

const pct = (n: number, d: number) => (d === 0 ? "–" : `${Math.round((n / d) * 100)}% (${n}/${d})`);

function report(results: Result[], repeat: number): string {
  const done = results.filter((r) => !r.error);
  const corn = done.filter((r) => !isNotCornLabel(r.label));
  const diseased = corn.filter((r) => !isHealthyLabel(r.label));
  const healthy = corn.filter((r) => isHealthyLabel(r.label));
  const notCorn = done.filter((r) => isNotCornLabel(r.label));
  const count = (rs: Result[], f: (r: Result) => boolean) => rs.filter(f).length;

  const lines = [
    `# AI scanner accuracy test`,
    ``,
    `${new Date().toISOString().slice(0, 10)} · ${done.length} photos scanned` +
      (results.length > done.length ? ` · ${results.length - done.length} failed (AI unavailable)` : "") +
      ` · each photo scanned ${repeat}× · ${variantName}`,
    ``,
    `## Summary`,
    ``,
    `| Measure | Result |`,
    `|---|---|`,
    `| Right answer overall | ${pct(count(done, (r) => r.correct), done.length)} |`,
    `| Diseased leaves: right problem named | ${pct(count(diseased, (r) => r.correct), diseased.length)} |`,
    `| Diseased leaves: right problem in the answer or its 2 lookalikes | ${pct(count(diseased, (r) => r.inTop3), diseased.length)} |`,
    `| Healthy leaves called healthy | ${pct(count(healthy, (r) => r.correct), healthy.length)} |`,
    `| Non-corn photos refused | ${pct(count(notCorn, (r) => r.correct), notCorn.length)} |`,
    ...(repeat > 1 ? [`| Same answer every time | ${pct(count(done, (r) => r.consistent), done.length)} |`] : []),
    `| Average time per scan | ${done.length ? (done.reduce((s, r) => s + r.seconds, 0) / done.length).toFixed(1) : "–"}s |`,
    ``,
    `## When the AI says it is sure (corn photos)`,
    ``,
    `| AI confidence | Photos | Right |`,
    `|---|---|---|`,
    ...(["HIGH", "MEDIUM", "LOW"] as const).map((lvl) => {
      const rs = corn.filter((r) => r.level === lvl);
      return `| ${lvl} | ${rs.length} | ${pct(count(rs, (r) => r.correct), rs.length)} |`;
    }),
    ``,
    `## By problem`,
    ``,
    `| True problem | Photos | Right | In answer or lookalikes |`,
    `|---|---|---|---|`,
    ...[...new Set(done.map((r) => r.label))].sort().map((label) => {
      const rs = done.filter((r) => r.label === label);
      return `| ${label} | ${rs.length} | ${pct(count(rs, (r) => r.correct), rs.length)} | ${pct(count(rs, (r) => r.inTop3), rs.length)} |`;
    }),
    ``,
    `## Every photo`,
    ``,
    `Check the "AI said" column by eye: names are matched automatically and a new name may be missed.`,
    ``,
    `| Photo | True problem | AI said | Right | Confidence |`,
    `|---|---|---|---|---|`,
    ...results.map((r) =>
      r.error
        ? `| ${r.file} | ${r.label} | FAILED: ${r.error} | – | – |`
        : `| ${r.file} | ${r.label} | ${r.answers.join(" / ")} | ${r.correct ? "yes" : r.inTop3 ? "lookalike" : "NO"} | ${r.level} |`,
    ),
    ``,
  ];
  return lines.join("\n");
}

// ── Main ──────────────────────────────────────────────────────────────────────

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const folder = arg("--photos");
  if (!folder) throw new Error("Give the photo folder: --photos <folder>");
  const repeat = Math.max(1, Number(arg("--repeat") ?? 1));
  const promptArg = arg("--prompt");
  const thinking = arg("--thinking") as "MINIMAL" | "LOW" | "MEDIUM" | undefined;
  if (promptArg && promptArg !== "v1") throw new Error("--prompt can only be v1");
  settings = { ...(promptArg && { prompt: DIAGNOSIS_PROMPT_V1 }), ...(thinking && { thinkingLevel: thinking }) };
  variantName = [promptArg ? `prompt ${promptArg}` : "app prompt", thinking ? `thinking ${thinking}` : "app thinking"].join(", ");
  const suffix = [promptArg, thinking?.toLowerCase()].filter(Boolean).join("-");
  const out = arg("--out") ?? join(folder, `scan-accuracy-report${suffix ? `-${suffix}` : ""}.md`);

  const labels = readdirSync(folder).filter((f) => statSync(join(folder, f)).isDirectory());
  if (labels.length === 0) throw new Error(`No label folders in ${folder}. Make one folder per true answer.`);

  const results: Result[] = [];
  for (const label of labels) {
    for (const file of readdirSync(join(folder, label)).filter((f) => PHOTO.test(extname(f)))) {
      const r = await scanPhoto(label, join(folder, label, file), file, repeat);
      results.push(r);
      console.log(
        `${r.error ? "FAILED" : r.correct ? "right " : r.inTop3 ? "close " : "WRONG "} | ${label} → ${r.error ?? r.answers.join(" / ")} | ${r.level} | ${file}`,
      );
    }
  }
  const text = report(results, repeat);
  writeFileSync(out, text);
  console.log(`\n${text.split("## By problem")[0]}\nFull report: ${out}`);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exitCode = 1;
});
