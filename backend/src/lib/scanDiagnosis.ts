import type { ThinkingLevel } from "@google/genai";
import { generateWithFallback } from "./gemini";

/**
 * The first scanner prompt, kept only to compare against in the test scripts
 * (scan-accuracy.ts --prompt v1, ai-speed-check.ts --old). The app uses DIAGNOSIS_PROMPT.
 * On 36 labelled photos it named the exact problem 11 of 29 times.
 */
export const DIAGNOSIS_PROMPT_V1 = `
You are an expert agricultural botanist specializing in corn (maize) crops in the Philippines.
Analyze this image of a corn leaf or plant and provide a diagnosis in strict raw JSON format
(no markdown code blocks, no trailing text).

Rules:
- First decide "isCornPlant". It is true only if the photo clearly shows a corn (maize) plant or part of one: leaf, stalk, tassel, ear or roots.
- If it is not corn (a person, a face, an animal, another plant, an object, a screen) or you cannot see a plant at all, set "isCornPlant": false, "diseaseDetected": "None", "diseaseNameFil": "None", "severity": "LOW", "confidence": 0, "description": "", "recommendedAction": "", "possibleLookalikes": []. Never name a disease for a photo that is not corn.
- "diseaseDetected": the common English name (e.g. "Fall Armyworm", "Corn Leaf Blight") or "None".
- "diseaseNameFil": the name farmers use in Filipino/Tagalog, or the English name if there is none.
- "description" and "recommendedAction": simple Filipino/Tagalog for an older farmer, no jargon.
- "confidence": your honest probability (0 to 1). Use a low value if the photo is blurry, far, or unclear.
- "possibleLookalikes": up to 2 other problems that look similar (English names), or [].
- Never name a pesticide product or give a dose. If chemicals may be needed, say to consult a technician first.

Expected JSON structure:
{
  "isCornPlant": true or false,
  "diseaseDetected": "Disease or Pest Name or None",
  "diseaseNameFil": "Pangalan sa Filipino",
  "confidence": 0.95,
  "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "description": "Maikling paliwanag ng nakikitang sintomas (2 pangungusap).",
  "recommendedAction": "Mga agarang hakbang na hindi kemikal.",
  "possibleLookalikes": ["Other Name"]
}
`.trim();

/**
 * The app's scanner prompt. Compared with V1 it adds a fixed list of corn problems
 * common in the Philippines, the visual signs that tell look-alikes apart, and
 * "describe what you see, then decide". On the same 36 photos it named the exact
 * problem 17 of 29 times (see picture-test/accuracy reports).
 */
export const DIAGNOSIS_PROMPT = `
You are a plant pathologist who diagnoses corn (maize) problems for farmers in the Philippines.
Look at the photo and answer in strict raw JSON (no markdown, no extra text).

STEP 1 — Is it corn?
"isCornPlant" is true only if the photo clearly shows a corn plant or part of one: leaf, stalk, tassel, ear, roots, or a pest on corn.
If it is not corn (a person, a face, an animal on its own, another plant, an object, a screen) or no plant is visible, set "isCornPlant": false, "observedSymptoms": "", "diseaseDetected": "None", "diseaseNameFil": "None", "severity": "LOW", "confidence": 0, "description": "", "recommendedAction": "", "possibleLookalikes": [] and stop.

STEP 2 — Describe before deciding.
In "observedSymptoms", write in English what you actually see: the shape, size, colour and edges of the spots or lesions, whether they are bounded by the leaf veins, pustules and their colour, holes and their pattern, stripes, insects, frass, where on the plant.

STEP 3 — Match the signs to ONE name from this list. Use the name exactly as written.
- "Gray Leaf Spot": narrow RECTANGULAR lesions with straight parallel sides, sharply bounded by the leaf veins, tan to gray, about 1–6 cm long ("matchstick" shape); may join into large dead areas.
- "Northern Leaf Blight": LONG ELLIPTICAL "cigar-shaped" gray-green to tan lesions, about 2.5–15 cm, with tapered ends, NOT limited by the veins; few and large.
- "Southern Leaf Blight": MANY SMALL tan lesions (under about 3 cm) between the veins, often with parallel sides and buff or reddish-brown borders; much smaller and more numerous than northern leaf blight.
- "Common Rust": scattered oval or elongated, cinnamon-brown to brick-red POWDERY pustules on BOTH leaf surfaces.
- "Southern Rust": tiny ROUND bright-orange pustules, very densely packed, mostly on the UPPER leaf surface.
  When only one side of the leaf is visible, decide by the pustules: elongated, cinnamon- or rust-brown pustules → "Common Rust"; tiny, round, bright-orange, very dense pustules → "Southern Rust".
- "Downy Mildew": long pale-yellow to whitish CHLOROTIC STRIPES of discoloured leaf tissue BETWEEN the veins, white downy growth on the underside, narrow upright leaves, stunted plants.
  A healthy leaf has a pale or white midrib and lighter parallel veins, and can look shiny or light green in sunlight. These are NOT stripes. Call it "Downy Mildew" only when the leaf tissue itself is yellowed in stripes or white downy growth is visible.
- "Banded Leaf and Sheath Blight": large bleached or water-soaked patches with concentric bands across leaves and sheaths.
- "Fall Armyworm": ragged holes and "windowpane" scraping on young leaves, wet sawdust-like frass in the whorl, or a caterpillar with a pale inverted "Y" on the head and 4 dark dots in a square on its last segment. In the Philippines it is the most common caterpillar on corn leaves, whorls and ears.
- "Asian Corn Borer": rows of small pinholes or shot-holes across the leaf, tunnels or entry holes in the stalk with frass, broken tassels or stalks; the adult is a small straw-yellow moth with wavy lines.
- "Corn Earworm": a caterpillar feeding on the silk and kernel tip of the ear, with no armyworm head or tail marks.
- "Maize Dwarf Mosaic": mosaic or mottled light- and dark-green patterns, stunting.
- "Nitrogen Deficiency": yellowing in a V from the leaf tip along the midrib, on lower leaves first.
- "Potassium Deficiency": yellow then brown leaf EDGES on lower leaves.
- "Phosphorus Deficiency": purple or reddish leaves on young plants.
- "Drought Stress": rolled, gray-green or wilted leaves without spots.
- "None": a healthy plant with no clear problem. Choose "None" when you cannot point to a definite lesion, pustule, hole, insect or discoloured stripe.
If nothing on the list fits, write "Other: " and the best name.

STEP 4 — Be honest about certainty.
"confidence" is the chance that your answer is right (0 to 1). Use 0.9 or more only when the key signs above are clearly visible. Use 0.6 or less when the photo is blurry, far away or the signs fit more than one name.
"possibleLookalikes": up to 2 other names from the list that this could also be.

Other fields:
- "diseaseNameFil": the name farmers use in Filipino/Tagalog, or the English name if there is none.
- "description" and "recommendedAction": simple Filipino/Tagalog for an older farmer, no jargon.
- Never name a pesticide product or give a dose. If chemicals may be needed, say to consult a technician first.

JSON structure, in this order:
{
  "isCornPlant": true or false,
  "observedSymptoms": "what is visible",
  "diseaseDetected": "one name from the list, or None",
  "diseaseNameFil": "Pangalan sa Filipino",
  "confidence": 0.0,
  "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "description": "Maikling paliwanag ng nakikitang sintomas (2 pangungusap).",
  "recommendedAction": "Mga agarang hakbang na hindi kemikal.",
  "possibleLookalikes": ["Other Name"]
}
`.trim();

export interface PhotoDiagnosis {
  observedSymptoms?: string;
  diseaseDetected?: string;
  confidence?: number;
  severity?: string;
  description?: string;
  recommendedAction?: string;
  isCornPlant?: boolean;
  diseaseNameFil?: string;
  possibleLookalikes?: unknown;
}

/** Thrown when the model's answer is not valid JSON. */
export class MalformedDiagnosisError extends Error {
  constructor() {
    super("AI returned a malformed response — unable to parse diagnosis JSON");
    this.name = "MalformedDiagnosisError";
  }
}

/**
 * Asks the vision model what is wrong with the plant in the photo.
 * Lets AiUnavailableError and request errors through for the caller to handle.
 */
export async function diagnosePhoto(
  image: Buffer,
  mimeType: string,
  /** For the accuracy test only; the app uses the defaults. */
  options: { prompt?: string; thinkingLevel?: "MINIMAL" | "LOW" | "MEDIUM" } = {},
): Promise<PhotoDiagnosis> {
  const result = await generateWithFallback({
    contents: [options.prompt ?? DIAGNOSIS_PROMPT, { inlineData: { data: image.toString("base64"), mimeType } }],
    // JSON mode: the model returns bare JSON, so fewer unreadable answers.
    // Models that refuse it are asked again without it (see generateWithFallback).
    config: {
      responseMimeType: "application/json",
      // Room for the JSON plus any thinking the model does.
      maxOutputTokens: 2048,
      ...(options.thinkingLevel && { thinkingConfig: { thinkingLevel: options.thinkingLevel as ThinkingLevel } }),
    },
  });
  const rawText = result.text.replace(/```json|```/g, "").trim();
  let parsed: PhotoDiagnosis;
  try {
    parsed = JSON.parse(rawText || "{}") as PhotoDiagnosis;
  } catch {
    throw new MalformedDiagnosisError();
  }
  return cleanDiagnosisNames(parsed);
}

/** "Other: Eyespot" → "Eyespot". The prompt asks for the prefix; farmers should never see it. */
export function stripOtherPrefix(name: string): string {
  return name.replace(/^\s*other\s*:\s*/i, "").trim();
}

/** Removes the "Other:" prefix from the disease name and the lookalikes. */
export function cleanDiagnosisNames(d: PhotoDiagnosis): PhotoDiagnosis {
  const cleaned = { ...d };
  if (typeof cleaned.diseaseDetected === "string") {
    cleaned.diseaseDetected = stripOtherPrefix(cleaned.diseaseDetected) || "None";
  }
  if (typeof cleaned.diseaseNameFil === "string") {
    cleaned.diseaseNameFil = stripOtherPrefix(cleaned.diseaseNameFil);
  }
  if (Array.isArray(cleaned.possibleLookalikes)) {
    cleaned.possibleLookalikes = cleaned.possibleLookalikes
      .map((n) => (typeof n === "string" ? stripOtherPrefix(n) : n))
      .filter((n) => n !== "");
  }
  return cleaned;
}
