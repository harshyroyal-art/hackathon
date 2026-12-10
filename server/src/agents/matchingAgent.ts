import { randomUUID } from 'node:crypto';
import { evaluateMatchWithGemini } from '../services/geminiService.js';
import { MatchBreakdown, MatchRecord, Report } from '../types.js';

export const MATCH_SCORE_THRESHOLD = 35;
export const MATCH_DISCLAIMER =
  'Indicative match score only — does not prove ownership or guarantee a correct match. Verify private details before handoff.';

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  return new Set(words);
}

/**
 * Pure deterministic matching function between a lost report and a found report.
 * Returns score 0-100, transparent breakdown, and human-readable reasons.
 */
export function computeDeterministicMatch(
  lostReport: Report,
  foundReport: Report,
): { score: number; breakdown: MatchBreakdown; reasons: string[] } {
  const reasons: string[] = [];

  // 1. Category (0 - 25)
  let categoryScore = 0;
  if (lostReport.category === foundReport.category) {
    categoryScore = 25;
    reasons.push(`Same category (${lostReport.category})`);
  } else {
    reasons.push(
      `Different categories (${lostReport.category} vs ${foundReport.category})`,
    );
  }

  // 2. Text & Tag overlap (0 - 35)
  const lostTokens = new Set([
    ...tokenize(lostReport.title),
    ...tokenize(lostReport.description),
    ...lostReport.extractedTags.map((t) => t.toLowerCase()),
    ...tokenize(lostReport.imageSummary || ''),
  ]);
  const foundTokens = new Set([
    ...tokenize(foundReport.title),
    ...tokenize(foundReport.description),
    ...foundReport.extractedTags.map((t) => t.toLowerCase()),
    ...tokenize(foundReport.imageSummary || ''),
  ]);

  const sharedTokens: string[] = [];
  for (const token of lostTokens) {
    if (foundTokens.has(token) && token.length >= 3) {
      sharedTokens.push(token);
    }
  }

  const unionSize = new Set([...lostTokens, ...foundTokens]).size || 1;
  const jaccard = sharedTokens.length / unionSize;
  // Combine Jaccard ratio with direct shared keyword count for short descriptions
  const rawTextScore = Math.min(35, Math.round(jaccard * 55 + sharedTokens.length * 4));
  const textScore = Math.max(0, rawTextScore);

  if (sharedTokens.length > 0) {
    reasons.push(`Overlapping keywords: ${sharedTokens.slice(0, 5).join(', ')}`);
  }

  // 3. Location proximity (0 - 20)
  let locationScore = 0;
  const lostLoc = lostReport.locationZone.toLowerCase();
  const foundLoc = foundReport.locationZone.toLowerCase();
  if (lostLoc === foundLoc) {
    locationScore = 20;
    reasons.push(`Same campus zone (${lostReport.locationZone})`);
  } else {
    const lostLocWords = tokenize(lostLoc);
    const foundLocWords = tokenize(foundLoc);
    const overlap = [...lostLocWords].filter((w) => foundLocWords.has(w) && w.length >= 3);
    if (overlap.length > 0) {
      locationScore = 10;
      reasons.push(
        `Nearby campus zones (${lostReport.locationZone} / ${foundReport.locationZone})`,
      );
    }
  }

  // 4. Temporal plausibility (0 - 20)
  let timingScore = 0;
  const lostMs = new Date(lostReport.eventDateTime).getTime();
  const foundMs = new Date(foundReport.eventDateTime).getTime();
  if (!Number.isNaN(lostMs) && !Number.isNaN(foundMs)) {
    const diffHours = (foundMs - lostMs) / (1000 * 60 * 60);
    if (diffHours >= 0 && diffHours <= 48) {
      timingScore = 20;
      reasons.push(`Found ${Math.round(diffHours)}h after reported loss`);
    } else if (diffHours > 48 && diffHours <= 168) {
      timingScore = 12;
      reasons.push(`Found within ${Math.round(diffHours / 24)} days after loss`);
    } else if (diffHours >= -4 && diffHours < 0) {
      // Small clock/approximate time tolerance
      timingScore = 12;
      reasons.push('Reported around the same time window');
    } else if (diffHours > 168 && diffHours <= 720) {
      timingScore = 5;
      reasons.push('Reported within the same month');
    }
  }

  const total = Math.min(98, categoryScore + textScore + locationScore + timingScore);

  return {
    score: total,
    breakdown: {
      category: categoryScore,
      text: textScore,
      location: locationScore,
      timing: timingScore,
      aiSemantic: 0,
    },
    reasons,
  };
}

/**
 * Evaluates a newly created report against all opposite-type open/matched reports.
 */
export async function runMatchingAgent(
  newReport: Report,
  allReports: Report[],
): Promise<MatchRecord[]> {
  const oppositeType = newReport.type === 'lost' ? 'found' : 'lost';
  const candidates = allReports.filter(
    (r) =>
      r.id !== newReport.id &&
      r.type === oppositeType &&
      r.status !== 'recovered',
  );

  const matches: MatchRecord[] = [];

  for (const candidate of candidates) {
    const lostReport = newReport.type === 'lost' ? newReport : candidate;
    const foundReport = newReport.type === 'found' ? newReport : candidate;

    const det = computeDeterministicMatch(lostReport, foundReport);

    // Only invoke Gemini for plausible candidates (deterministic >= 20) to stay efficient
    let aiSemantic = 0;
    let aiAssisted = false;
    const reasons = [...det.reasons];

    if (det.score >= 20) {
      const aiEval = await evaluateMatchWithGemini(lostReport, foundReport);
      if (aiEval) {
        aiSemantic = aiEval.semanticScore;
        aiAssisted = true;
        reasons.push(`Gemini insight: ${aiEval.explanation}`);
      }
    }

    // Blend deterministic (max 100) with AI semantic (0-25) while keeping cap at 98
    const finalScore = aiAssisted
      ? Math.min(98, Math.round(det.score * 0.78 + aiSemantic))
      : det.score;

    if (finalScore >= MATCH_SCORE_THRESHOLD) {
      matches.push({
        id: `match_${randomUUID().slice(0, 8)}`,
        lostReportId: lostReport.id,
        foundReportId: foundReport.id,
        score: finalScore,
        breakdown: {
          ...det.breakdown,
          aiSemantic,
        },
        reasons,
        disclaimer: MATCH_DISCLAIMER,
        aiAssisted,
        createdAt: new Date().toISOString(),
      });
    }
  }

  return matches.sort((a, b) => b.score - a.score);
}
