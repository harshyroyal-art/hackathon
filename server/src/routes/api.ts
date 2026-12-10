import { Router } from 'express';
import multer from 'multer';
import { getCapabilities } from '../config/cloud.js';
import { canReviewClaim, DEMO_USERS, requireAuth } from '../middleware/auth.js';
import { getDataStore } from '../services/dataStore.js';
import {
  ConflictError,
  createReportWithWorkflow,
  decideClaimWithWorkflow,
  ForbiddenError,
  NotFoundError,
  submitClaimWithWorkflow,
  toPublicReport,
} from '../services/workflowOrchestrator.js';
import {
  MAX_IMAGE_BYTES,
  sanitizeText,
  validateClaimInput,
  validateReportInput,
  validateUploadedImage,
  ValidationError,
} from '../utils/validation.js';
import { CAMPUS_ZONES, ClaimRecord, ITEM_CATEGORIES } from '../types.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES },
});

export function createApiRouter(): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    const capabilities = getCapabilities();
    res.json({
      status: 'ok',
      service: 'traceback-api',
      capabilities,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/meta', (req, res) => {
    const capabilities = getCapabilities();
    res.json({
      categories: ITEM_CATEGORIES,
      campusZones: CAMPUS_ZONES,
      capabilities,
      currentUser: req.user || null,
      demoUsers: capabilities.mode === 'demo' ? Object.values(DEMO_USERS) : [],
    });
  });

  router.get('/reports', async (req, res, next) => {
    try {
      const store = getDataStore();
      const [reports, allClaims] = await Promise.all([
        store.listReports(),
        store.listClaims(),
      ]);

      const claimsByReport = new Map<string, ClaimRecord[]>();
      for (const c of allClaims) {
        const list = claimsByReport.get(c.reportId) || [];
        list.push(c);
        claimsByReport.set(c.reportId, list);
      }

      const typeFilter = req.query.type;
      const categoryFilter = req.query.category;
      const searchFilter =
        typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      const filtered = reports.filter((r) => {
        if (typeFilter === 'lost' || typeFilter === 'found') {
          if (r.type !== typeFilter) return false;
        }
        if (typeof categoryFilter === 'string' && categoryFilter !== 'all') {
          if (r.category !== categoryFilter) return false;
        }
        if (searchFilter) {
          const hay = `${r.title} ${r.description} ${r.locationZone} ${r.extractedTags.join(' ')}`.toLowerCase();
          if (!hay.includes(searchFilter)) return false;
        }
        return true;
      });

      const publicReports = filtered.map((r) =>
        toPublicReport(r, req.user, claimsByReport.get(r.id) || []),
      );
      res.json({ reports: publicReports });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/reports',
    requireAuth,
    upload.single('image'),
    async (req, res, next) => {
      try {
        validateUploadedImage(req.file);
        const validated = validateReportInput(req.body as Record<string, unknown>);
        const store = getDataStore();
        const { report, matches } = await createReportWithWorkflow(
          store,
          validated,
          req.user!,
          req.file,
        );

        res.status(201).json({
          report: toPublicReport(report, req.user, []),
          matches,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/matches', async (_req, res, next) => {
    try {
      const store = getDataStore();
      const matches = await store.listMatches();
      res.json({ matches });
    } catch (err) {
      next(err);
    }
  });

  router.get('/claims', requireAuth, async (req, res, next) => {
    try {
      const store = getDataStore();
      const [claims, reports] = await Promise.all([
        store.listClaims(),
        store.listReports(),
      ]);
      const reportMap = new Map(reports.map((r) => [r.id, r]));

      // Filter claims: users only see claims they submitted OR claims on reports they own (or reviewer)
      const visibleClaims = claims
        .filter((c) => {
          if (c.claimantId === req.user!.uid) return true;
          const report = reportMap.get(c.reportId);
          return report ? canReviewClaim(report, req.user) : false;
        })
        .map((c) => {
          const report = reportMap.get(c.reportId);
          return {
            ...c,
            reportTitle: report?.title || 'Unknown Item',
            reportType: report?.type || 'found',
            canReview: report ? canReviewClaim(report, req.user) : false,
          };
        });

      res.json({ claims: visibleClaims });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reports/:id/claims', requireAuth, async (req, res, next) => {
    try {
      const validated = validateClaimInput(req.body as Record<string, unknown>);
      const store = getDataStore();
      const result = await submitClaimWithWorkflow(
        store,
        String(req.params.id),
        validated,
        req.user!,
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/claims/:id/decision', requireAuth, async (req, res, next) => {
    try {
      const decision = req.body?.decision;
      if (decision !== 'approved' && decision !== 'rejected') {
        throw new ValidationError('Decision must be "approved" or "rejected".', [
          { field: 'decision', message: 'Invalid decision value.' },
        ]);
      }
      const reviewerNote = sanitizeText(req.body?.reviewerNote, 300) || undefined;
      const store = getDataStore();
      const result = await decideClaimWithWorkflow(
        store,
        String(req.params.id),
        decision,
        reviewerNote,
        req.user!,
      );
      res.json({
        claim: result.claim,
        report: toPublicReport(result.report, req.user, [result.claim]),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/notifications', requireAuth, async (req, res, next) => {
    try {
      const store = getDataStore();
      const notifications = await store.listNotifications(req.user!.uid);
      res.json({ notifications });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/:id/read', requireAuth, async (req, res, next) => {
    try {
      const store = getDataStore();
      const ok = await store.markNotificationRead(
        String(req.params.id),
        req.user!.uid,
      );
      if (!ok) {
        throw new NotFoundError('Notification not found.');
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Error handler for API routes
  router.use(
    (
      err: unknown,
      _req: import('express').Request,
      res: import('express').Response,
      _next: import('express').NextFunction,
    ) => {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message, details: err.details });
        return;
      }
      if (
        err instanceof ForbiddenError ||
        err instanceof NotFoundError ||
        err instanceof ConflictError
      ) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      if (err instanceof multer.MulterError) {
        res.status(400).json({
          error:
            err.code === 'LIMIT_FILE_SIZE'
              ? 'Uploaded image exceeds the 5 MB size limit.'
              : 'Invalid file upload.',
        });
        return;
      }
      console.error('[api] Unhandled error:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'An unexpected server error occurred.' });
    },
  );

  return router;
}
