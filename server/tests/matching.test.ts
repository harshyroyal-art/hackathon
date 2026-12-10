import assert from 'node:assert/strict';
import test from 'node:test';
import { computeDeterministicMatch, MATCH_SCORE_THRESHOLD } from '../src/agents/matchingAgent.js';
import { Report } from '../src/types.js';

function makeReport(overrides: Partial<Report>): Report {
  const now = new Date().toISOString();
  return {
    id: 'rep_test',
    type: 'lost',
    title: 'Sample Item',
    category: 'Electronics',
    description: 'Sample description for testing.',
    locationZone: 'Main Library',
    eventDateTime: now,
    contactInfo: 'test@campus.edu',
    reporterId: 'user-1',
    reporterName: 'User One',
    status: 'open',
    extractedTags: [],
    verificationQuestions: [],
    workflow: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test('computeDeterministicMatch scores high for matching category, keywords, zone, and plausible timing', () => {
  const lostTime = new Date('2026-12-01T10:00:00Z');
  const foundTime = new Date('2026-12-01T13:00:00Z');

  const lost = makeReport({
    id: 'rep_l1',
    type: 'lost',
    title: 'White AirPods Pro Case',
    category: 'Electronics',
    description: 'White charging case with blue planet sticker on back',
    locationZone: 'Main Library',
    eventDateTime: lostTime.toISOString(),
    extractedTags: ['airpods', 'white', 'case', 'sticker', 'planet'],
  });

  const found = makeReport({
    id: 'rep_f1',
    type: 'found',
    title: 'White Earbuds Case with Sticker',
    category: 'Electronics',
    description: 'Found white charging case with a sticker near printer',
    locationZone: 'Main Library',
    eventDateTime: foundTime.toISOString(),
    extractedTags: ['white', 'earbuds', 'case', 'sticker'],
  });

  const result = computeDeterministicMatch(lost, found);
  assert.ok(result.score >= MATCH_SCORE_THRESHOLD, `Expected score >= ${MATCH_SCORE_THRESHOLD}, got ${result.score}`);
  assert.ok(result.score <= 98, 'Score must never exceed 98 (never imply 100% certainty)');
  assert.equal(result.breakdown.category, 25);
  assert.equal(result.breakdown.location, 20);
  assert.equal(result.breakdown.timing, 20);
  assert.ok(result.reasons.some((r) => r.includes('Same category')));
});

test('computeDeterministicMatch scores low for unrelated items in different categories and zones', () => {
  const lost = makeReport({
    type: 'lost',
    title: 'Red Winter Jacket',
    category: 'Clothing',
    description: 'Puffy red winter coat with hood',
    locationZone: 'Sports & Recreation Center',
    extractedTags: ['red', 'winter', 'jacket', 'coat'],
  });

  const found = makeReport({
    type: 'found',
    title: 'Silver Graphing Calculator',
    category: 'Electronics',
    description: 'TI-84 calculator left on desk',
    locationZone: 'Main Library',
    extractedTags: ['silver', 'graphing', 'calculator'],
  });

  const result = computeDeterministicMatch(lost, found);
  assert.ok(result.score < MATCH_SCORE_THRESHOLD, `Expected low score < ${MATCH_SCORE_THRESHOLD}, got ${result.score}`);
});
