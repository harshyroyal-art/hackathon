import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_IMAGE_BYTES,
  sanitizeText,
  validateClaimInput,
  validateReportInput,
  validateUploadedImage,
  ValidationError,
} from '../src/utils/validation.js';

test('sanitizeText strips angle brackets and trims whitespace', () => {
  const cleaned = sanitizeText('  <script>alert(1)</script> Blue   Bottle  ', 100);
  assert.equal(cleaned, 'scriptalert(1)/script Blue Bottle');
});

test('validateReportInput accepts valid report and normalizes ISO date', () => {
  const validated = validateReportInput({
    type: 'lost',
    title: 'Blue Hydro Flask',
    category: 'Bottles & Accessories',
    description: '32oz blue insulated water bottle with mountain sticker',
    locationZone: 'Main Library',
    eventDateTime: '2026-12-01T14:30:00Z',
    contactInfo: 'student@campus.edu',
  });

  assert.equal(validated.type, 'lost');
  assert.equal(validated.title, 'Blue Hydro Flask');
  assert.equal(validated.eventDateTime, '2026-12-01T14:30:00.000Z');
});

test('validateReportInput rejects missing or invalid fields with ValidationError', () => {
  assert.throws(
    () =>
      validateReportInput({
        type: 'invalid',
        title: 'A',
        category: 'InvalidCategory',
        description: 'short',
        locationZone: '',
        eventDateTime: 'not-a-date',
        contactInfo: 'x',
      }),
    ValidationError,
  );
});

test('validateClaimInput enforces minimum identifying detail length', () => {
  assert.throws(() => validateClaimInput({ identifyingDetail: 'hi' }), ValidationError);
  const valid = validateClaimInput({ identifyingDetail: 'Has a small NASA sticker on the bottom' });
  assert.equal(valid.identifyingDetail, 'Has a small NASA sticker on the bottom');
});

test('validateUploadedImage rejects unsupported MIME types and oversized files', () => {
  assert.throws(
    () =>
      validateUploadedImage({
        mimetype: 'application/pdf',
        size: 1024,
      } as Express.Multer.File),
    ValidationError,
  );

  assert.throws(
    () =>
      validateUploadedImage({
        mimetype: 'image/png',
        size: MAX_IMAGE_BYTES + 1,
      } as Express.Multer.File),
    ValidationError,
  );

  assert.doesNotThrow(() =>
    validateUploadedImage({
      mimetype: 'image/jpeg',
      size: 2048,
    } as Express.Multer.File),
  );
});
