import { getGeminiClient, getGeminiModel } from '../config/cloud.js';
import { Report } from '../types.js';

export interface GeminiIntakeAnalysis {
  tags: string[];
  imageSummary?: string;
  verificationQuestions: string[];
  aiUsed: boolean;
}

export interface GeminiMatchEvaluation {
  semanticScore: number; // 0-25 points
  explanation: string;
  aiUsed: boolean;
}

function safeParseJson<T>(text: string): T | null {
  try {
    const cleaned = text.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

/**
 * Uses Gemini (when configured) to extract structured tags, summarize an uploaded image,
 * and suggest ownership verification questions. Falls back gracefully if unavailable.
 */
export async function analyzeItemWithGemini(params: {
  title: string;
  category: string;
  description: string;
  locationZone: string;
  imageBuffer?: Buffer;
  imageMimeType?: string;
}): Promise<GeminiIntakeAnalysis | null> {
  const client = getGeminiClient();
  if (!client) return null;

  try {
    const prompt = [
      'You are assisting a campus Lost & Found system.',
      'Analyze this item report and return STRICT JSON only with keys:',
      '- "tags": array of 4 to 8 lowercase single-word or short keywords (color, brand, type, distinguishing features).',
      '- "imageSummary": concise 1-sentence visual description if an image is provided, otherwise null.',
      '- "verificationQuestions": array of 2 short, specific questions an owner should answer to prove ownership (without revealing private details).',
      `Item title: ${params.title}`,
      `Category: ${params.category}`,
      `Description: ${params.description}`,
      `Approximate campus zone: ${params.locationZone}`,
    ].join('\n');

    const contents: Array<string | { inlineData: { data: string; mimeType: string } }> = [prompt];
    if (params.imageBuffer && params.imageMimeType) {
      contents.push({
        inlineData: {
          data: params.imageBuffer.toString('base64'),
          mimeType: params.imageMimeType,
        },
      });
    }

    const response = await client.models.generateContent({
      model: getGeminiModel(),
      contents,
    });

    const parsed = safeParseJson<{
      tags?: unknown;
      imageSummary?: unknown;
      verificationQuestions?: unknown;
    }>(response.text || '');

    if (!parsed) return null;

    const tags = Array.isArray(parsed.tags)
      ? parsed.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
      : [];
    const verificationQuestions = Array.isArray(parsed.verificationQuestions)
      ? parsed.verificationQuestions
          .filter((q): q is string => typeof q === 'string')
          .slice(0, 3)
      : [];
    const imageSummary =
      typeof parsed.imageSummary === 'string' && parsed.imageSummary.trim()
        ? parsed.imageSummary.trim()
        : undefined;

    return {
      tags,
      imageSummary,
      verificationQuestions,
      aiUsed: true,
    };
  } catch (err) {
    console.warn(
      '[gemini] Intake analysis failed, using deterministic fallback:',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return null;
  }
}

/**
 * Uses Gemini (when configured) to evaluate semantic similarity between a lost and found report.
 */
export async function evaluateMatchWithGemini(
  lostReport: Report,
  foundReport: Report,
): Promise<GeminiMatchEvaluation | null> {
  const client = getGeminiClient();
  if (!client) return null;

  try {
    const prompt = [
      'Compare these two campus Lost & Found reports and return STRICT JSON only:',
      '{ "semanticScore": <integer 0 to 25>, "explanation": "<1 concise sentence explaining why they may or may not match>" }',
      'Do NOT claim proof of ownership.',
      `LOST: "${lostReport.title}" (${lostReport.category}) at ${lostReport.locationZone}. Desc: ${lostReport.description}. ${lostReport.imageSummary ? `Image: ${lostReport.imageSummary}` : ''}`,
      `FOUND: "${foundReport.title}" (${foundReport.category}) at ${foundReport.locationZone}. Desc: ${foundReport.description}. ${foundReport.imageSummary ? `Image: ${foundReport.imageSummary}` : ''}`,
    ].join('\n');

    const response = await client.models.generateContent({
      model: getGeminiModel(),
      contents: prompt,
    });

    const parsed = safeParseJson<{ semanticScore?: unknown; explanation?: unknown }>(
      response.text || '',
    );
    if (!parsed || typeof parsed.semanticScore !== 'number') return null;

    const clamped = Math.max(0, Math.min(25, Math.round(parsed.semanticScore)));
    const explanation =
      typeof parsed.explanation === 'string' && parsed.explanation.trim()
        ? parsed.explanation.trim()
        : 'AI compared item descriptions and attributes.';

    return {
      semanticScore: clamped,
      explanation,
      aiUsed: true,
    };
  } catch (err) {
    console.warn(
      '[gemini] Match evaluation failed, using deterministic score only:',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return null;
  }
}
