import { ITEM_CATEGORIES, ItemCategory, ReportType } from '../types.js';

export interface ValidationErrorDetail {
  field: string;
  message: string;
}

export class ValidationError extends Error {
  public readonly statusCode = 400;
  public readonly details: ValidationErrorDetail[];

  constructor(message: string, details: ValidationErrorDetail[] = []) {
    super(message);
    this.name = 'ValidationError';
    this.details = details;
  }
}

/**
 * Strips HTML angle brackets and collapses excessive whitespace.
 */
export function sanitizeText(input: unknown, maxLength: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export interface ValidatedReportInput {
  type: ReportType;
  title: string;
  category: ItemCategory;
  description: string;
  locationZone: string;
  eventDateTime: string;
  contactInfo: string;
}

export function validateReportInput(body: Record<string, unknown>): ValidatedReportInput {
  const details: ValidationErrorDetail[] = [];

  const type = body.type;
  if (type !== 'lost' && type !== 'found') {
    details.push({ field: 'type', message: 'Report type must be "lost" or "found".' });
  }

  const title = sanitizeText(body.title, 120);
  if (title.length < 3) {
    details.push({ field: 'title', message: 'Item name must be at least 3 characters.' });
  }

  const category = body.category as ItemCategory;
  if (!ITEM_CATEGORIES.includes(category)) {
    details.push({ field: 'category', message: 'Please select a valid item category.' });
  }

  const description = sanitizeText(body.description, 1000);
  if (description.length < 10) {
    details.push({
      field: 'description',
      message: 'Description must be at least 10 characters with helpful details.',
    });
  }

  const locationZone = sanitizeText(body.locationZone, 120);
  if (locationZone.length < 2) {
    details.push({
      field: 'locationZone',
      message: 'Please provide an approximate campus location or zone.',
    });
  }

  const rawDate = typeof body.eventDateTime === 'string' ? body.eventDateTime.trim() : '';
  const parsedDate = rawDate ? new Date(rawDate) : null;
  if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
    details.push({ field: 'eventDateTime', message: 'Please provide a valid date and time.' });
  }

  const contactInfo = sanitizeText(body.contactInfo, 160);
  if (contactInfo.length < 4) {
    details.push({
      field: 'contactInfo',
      message: 'Please provide a secure contact method (campus email or handle).',
    });
  }

  if (details.length > 0) {
    throw new ValidationError('Invalid report submission.', details);
  }

  return {
    type: type as ReportType,
    title,
    category,
    description,
    locationZone,
    eventDateTime: parsedDate!.toISOString(),
    contactInfo,
  };
}

export interface ValidatedClaimInput {
  identifyingDetail: string;
  matchId?: string;
}

export function validateClaimInput(body: Record<string, unknown>): ValidatedClaimInput {
  const details: ValidationErrorDetail[] = [];
  const identifyingDetail = sanitizeText(body.identifyingDetail, 500);

  if (identifyingDetail.length < 5) {
    details.push({
      field: 'identifyingDetail',
      message:
        'Please provide a specific private identifying detail (at least 5 characters) to help verify ownership.',
    });
  }

  const matchId =
    typeof body.matchId === 'string' && body.matchId.trim().length > 0
      ? sanitizeText(body.matchId, 80)
      : undefined;

  if (details.length > 0) {
    throw new ValidationError('Invalid claim submission.', details);
  }

  return { identifyingDetail, matchId };
}

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateUploadedImage(file?: Express.Multer.File): void {
  if (!file) return;
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    throw new ValidationError('Unsupported image format. Only JPEG, PNG, and WebP are allowed.', [
      { field: 'image', message: 'Only JPEG, PNG, and WebP images are permitted.' },
    ]);
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new ValidationError('Image exceeds the 5 MB size limit.', [
      { field: 'image', message: 'Image must be 5 MB or smaller.' },
    ]);
  }
}
