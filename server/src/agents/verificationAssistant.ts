import { ClaimRecord, ItemCategory, Report } from '../types.js';

const CATEGORY_QUESTIONS: Record<ItemCategory, string[]> = {
  Electronics: [
    'What lock-screen wallpaper, case sticker, or engraving is on the device?',
    'What are the last 3-4 characters of the serial number or Bluetooth device name?',
  ],
  'Bags & Backpacks': [
    'Name 2 specific items, notebooks, or keychains inside the main or front pocket.',
    'Are there any pins, patches, scuffs, or tags on the outside?',
  ],
  'IDs & Keys': [
    'Describe the keyring, lanyard color, or number of keys attached.',
    'What specific building/room tag or card holder is attached?',
  ],
  'Books & Notes': [
    'Is there a name, sticky note, or highlighted chapter inside the book?',
    'What course code or cover wear distinguishes this copy?',
  ],
  'Bottles & Accessories': [
    'Describe any stickers, dents, or lid type on the bottle or accessory.',
    'What brand logo or color accent is on the cap or strap?',
  ],
  Clothing: [
    'What size tag, brand label, or pocket contents are present?',
    'Are there any unique stains, pins, or repairs on the item?',
  ],
  Other: [
    'What unique mark, engraving, or accessory distinguishes this item?',
    'Describe a detail not visible in a quick glance.',
  ],
};

export function getDefaultVerificationQuestions(category: ItemCategory): string[] {
  return CATEGORY_QUESTIONS[category] || CATEGORY_QUESTIONS.Other;
}

export interface ClaimReviewSummary {
  claimId: string;
  reportTitle: string;
  claimantName: string;
  prompts: string[];
  identifyingDetailLength: number;
  guidance: string;
}

/**
 * Verification Assistant: prepares structured review context for the finder/reviewer.
 * Never approves claims automatically.
 */
export function prepareClaimReviewContext(
  report: Report,
  claim: ClaimRecord,
): ClaimReviewSummary {
  const prompts =
    report.verificationQuestions.length > 0
      ? report.verificationQuestions
      : getDefaultVerificationQuestions(report.category);

  return {
    claimId: claim.id,
    reportTitle: report.title,
    claimantName: claim.claimantName,
    prompts,
    identifyingDetailLength: claim.identifyingDetail.length,
    guidance:
      'Compare the claimant’s private identifying detail against the actual item before approving. Contact info is only released upon explicit approval.',
  };
}
