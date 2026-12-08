import { generateWithFallback } from "./gemini";

export const DIAGNOSIS_PROMPT = `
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

export interface PhotoDiagnosis {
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
export async function diagnosePhoto(image: Buffer, mimeType: string): Promise<PhotoDiagnosis> {
  const result = await generateWithFallback({
    contents: [DIAGNOSIS_PROMPT, { inlineData: { data: image.toString("base64"), mimeType } }],
    // JSON mode: the model returns bare JSON, so fewer unreadable answers.
    // Models that refuse it are asked again without it (see generateWithFallback).
    config: { responseMimeType: "application/json", maxOutputTokens: 1024 },
  });
  const rawText = result.text.replace(/```json|```/g, "").trim();
  try {
    return JSON.parse(rawText || "{}") as PhotoDiagnosis;
  } catch {
    throw new MalformedDiagnosisError();
  }
}
