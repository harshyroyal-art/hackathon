import { analyzeItemWithGemini } from '../services/geminiService.js';
import { ItemCategory, WorkflowStep } from '../types.js';
import { ValidatedReportInput } from '../utils/validation.js';
import { getDefaultVerificationQuestions } from './verificationAssistant.js';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'from', 'that', 'this', 'was', 'were',
  'have', 'has', 'had', 'are', 'but', 'not', 'you', 'all', 'can', 'her', 'his',
  'one', 'our', 'out', 'day', 'get', 'has', 'him', 'how', 'man', 'new', 'now',
  'old', 'see', 'two', 'way', 'who', 'boy', 'did', 'its', 'let', 'put', 'say',
  'she', 'too', 'use', 'lost', 'found', 'item', 'left', 'around', 'about', 'inside',
]);

export function extractDeterministicTags(
  title: string,
  description: string,
  category: ItemCategory,
): string[] {
  const combined = `${title} ${description} ${category}`.toLowerCase();
  const tokens = combined
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  return Array.from(new Set(tokens)).slice(0, 12);
}

export interface IntakeResult {
  extractedTags: string[];
  imageSummary?: string;
  verificationQuestions: string[];
  workflow: WorkflowStep[];
  aiUsed: boolean;
}

export async function runIntakeAgent(
  input: ValidatedReportInput,
  imageFile?: Express.Multer.File,
): Promise<IntakeResult> {
  const now = new Date().toISOString();
  const deterministicTags = extractDeterministicTags(
    input.title,
    input.description,
    input.category,
  );

  const geminiResult = await analyzeItemWithGemini({
    title: input.title,
    category: input.category,
    description: input.description,
    locationZone: input.locationZone,
    imageBuffer: imageFile?.buffer,
    imageMimeType: imageFile?.mimetype,
  });

  const mergedTags = Array.from(
    new Set([...(geminiResult?.tags || []), ...deterministicTags]),
  ).slice(0, 12);

  const verificationQuestions =
    geminiResult?.verificationQuestions && geminiResult.verificationQuestions.length > 0
      ? geminiResult.verificationQuestions
      : getDefaultVerificationQuestions(input.category);

  const detail = geminiResult?.aiUsed
    ? `Validated report, extracted ${mergedTags.length} tags with Gemini${imageFile ? ' + image analysis' : ''}.`
    : `Validated report and extracted ${mergedTags.length} deterministic keywords.`;

  const workflow: WorkflowStep[] = [
    {
      step: 'intake',
      label: 'Intake',
      status: 'completed',
      detail,
      updatedAt: now,
    },
    {
      step: 'match_analysis',
      label: 'Match Analysis',
      status: 'pending',
      detail: 'Queued to compare against opposite-type campus reports.',
      updatedAt: now,
    },
    {
      step: 'ownership_check',
      label: 'Ownership Check',
      status: 'pending',
      detail: 'Awaiting a claim with private identifying details.',
      updatedAt: now,
    },
    {
      step: 'recovery',
      label: 'Recovery',
      status: 'pending',
      detail: 'Contact details stay private until a claim is approved.',
      updatedAt: now,
    },
  ];

  return {
    extractedTags: mergedTags,
    imageSummary: geminiResult?.imageSummary,
    verificationQuestions,
    workflow,
    aiUsed: Boolean(geminiResult?.aiUsed),
  };
}
