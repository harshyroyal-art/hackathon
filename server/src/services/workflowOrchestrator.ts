import { randomUUID } from 'node:crypto';
import { runIntakeAgent } from '../agents/intakeAgent.js';
import { runMatchingAgent } from '../agents/matchingAgent.js';
import {
  buildMatchNotifications,
  buildNotification,
} from '../agents/notificationService.js';
import { prepareClaimReviewContext } from '../agents/verificationAssistant.js';
import { canReviewClaim, canViewReportContact } from '../middleware/auth.js';
import { DataStore } from './dataStore.js';
import {
  AuthUser,
  ClaimRecord,
  MatchRecord,
  PublicReport,
  Report,
  WorkflowStep,
} from '../types.js';
import { ValidatedClaimInput, ValidatedReportInput } from '../utils/validation.js';

export class ForbiddenError extends Error {
  public readonly statusCode = 403;
}

export class NotFoundError extends Error {
  public readonly statusCode = 404;
}

export class ConflictError extends Error {
  public readonly statusCode = 409;
}

function updateWorkflowStep(
  workflow: WorkflowStep[],
  stepName: WorkflowStep['step'],
  status: WorkflowStep['status'],
  detail: string,
): WorkflowStep[] {
  const now = new Date().toISOString();
  return workflow.map((w) =>
    w.step === stepName ? { ...w, status, detail, updatedAt: now } : w,
  );
}

export function toPublicReport(
  report: Report,
  user: AuthUser | undefined,
  claimsForReport: ClaimRecord[],
): PublicReport {
  const isOwner = Boolean(user && report.reporterId === user.uid);
  const allowedContact = canViewReportContact(report, user, claimsForReport);
  const { contactInfo, ...rest } = report;
  return {
    ...rest,
    isOwner,
    canViewContact: allowedContact,
    ...(allowedContact ? { contactInfo } : {}),
  };
}

export async function createReportWithWorkflow(
  store: DataStore,
  input: ValidatedReportInput,
  user: AuthUser,
  imageFile?: Express.Multer.File,
): Promise<{ report: Report; matches: MatchRecord[] }> {
  const now = new Date().toISOString();
  const intake = await runIntakeAgent(input, imageFile);
  const imageUrl = imageFile ? await store.uploadImage(imageFile) : undefined;

  const report: Report = {
    id: `rep_${randomUUID().slice(0, 8)}`,
    type: input.type,
    title: input.title,
    category: input.category,
    description: input.description,
    locationZone: input.locationZone,
    eventDateTime: input.eventDateTime,
    imageUrl,
    imageSummary: intake.imageSummary,
    contactInfo: input.contactInfo,
    reporterId: user.uid,
    reporterName: user.name,
    status: 'open',
    extractedTags: intake.extractedTags,
    verificationQuestions: intake.verificationQuestions,
    workflow: intake.workflow,
    createdAt: now,
    updatedAt: now,
  };

  const existingReports = await store.listReports();
  const matches = await runMatchingAgent(report, existingReports);

  if (matches.length > 0) {
    report.status = 'matched';
    report.workflow = updateWorkflowStep(
      report.workflow,
      'match_analysis',
      'completed',
      `Found ${matches.length} potential match(es); top indicative score ${matches[0].score}%.`,
    );
  } else {
    report.workflow = updateWorkflowStep(
      report.workflow,
      'match_analysis',
      'completed',
      'Analyzed open reports; no strong match yet. Monitoring new submissions.',
    );
  }

  await store.saveReport(report);

  if (matches.length > 0) {
    await store.saveMatches(matches);
    const reportMap = new Map(existingReports.map((r) => [r.id, r]));
    reportMap.set(report.id, report);

    const notifications = [];
    for (const match of matches) {
      const lost = reportMap.get(match.lostReportId);
      const found = reportMap.get(match.foundReportId);
      if (lost && found) {
        notifications.push(...buildMatchNotifications(lost, found, match));
        const counterpart = lost.id === report.id ? found : lost;
        if (counterpart.status === 'open') {
          counterpart.status = 'matched';
          counterpart.workflow = updateWorkflowStep(
            counterpart.workflow,
            'match_analysis',
            'completed',
            `Matched with new ${report.type} report (${match.score}% indicative).`,
          );
          await store.saveReport(counterpart);
        }
      }
    }
    await store.saveNotifications(notifications);
  }

  return { report, matches };
}

export async function submitClaimWithWorkflow(
  store: DataStore,
  reportId: string,
  input: ValidatedClaimInput,
  claimant: AuthUser,
): Promise<{ claim: ClaimRecord; reviewSummary: ReturnType<typeof prepareClaimReviewContext> }> {
  const report = await store.getReport(reportId);
  if (!report) {
    throw new NotFoundError('Report not found.');
  }
  if (report.reporterId === claimant.uid) {
    throw new ConflictError('You cannot submit a claim on your own report.');
  }
  if (report.status === 'recovered') {
    throw new ConflictError('This item has already been marked as recovered.');
  }

  const now = new Date().toISOString();
  const claim: ClaimRecord = {
    id: `claim_${randomUUID().slice(0, 8)}`,
    reportId: report.id,
    matchId: input.matchId,
    claimantId: claimant.uid,
    claimantName: claimant.name,
    identifyingDetail: input.identifyingDetail,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  await store.saveClaim(claim);

  report.status = 'claimed';
  report.updatedAt = now;
  report.workflow = updateWorkflowStep(
    report.workflow,
    'ownership_check',
    'completed',
    `Claim submitted by ${claimant.name}; awaiting owner/reviewer verification.`,
  );
  await store.saveReport(report);

  await store.saveNotifications([
    buildNotification({
      userId: report.reporterId,
      type: 'claim_submitted',
      title: `New ownership claim on "${report.title}"`,
      message: `${claimant.name} submitted a private identifying detail for verification. Review it before releasing contact info.`,
      relatedReportId: report.id,
      relatedClaimId: claim.id,
    }),
  ]);

  const reviewSummary = prepareClaimReviewContext(report, claim);
  return { claim, reviewSummary };
}

export async function decideClaimWithWorkflow(
  store: DataStore,
  claimId: string,
  decision: 'approved' | 'rejected',
  reviewerNote: string | undefined,
  actor: AuthUser,
): Promise<{ claim: ClaimRecord; report: Report }> {
  const claim = await store.getClaim(claimId);
  if (!claim) {
    throw new NotFoundError('Claim not found.');
  }
  const report = await store.getReport(claim.reportId);
  if (!report) {
    throw new NotFoundError('Associated report not found.');
  }
  if (!canReviewClaim(report, actor)) {
    throw new ForbiddenError('Only the report owner or an authorized reviewer can decide this claim.');
  }
  if (claim.status !== 'pending') {
    throw new ConflictError(`This claim has already been ${claim.status}.`);
  }

  const now = new Date().toISOString();
  claim.status = decision;
  claim.reviewerNote = reviewerNote;
  claim.updatedAt = now;
  await store.saveClaim(claim);

  if (decision === 'approved') {
    report.status = 'recovered';
    report.updatedAt = now;
    report.workflow = updateWorkflowStep(
      report.workflow,
      'recovery',
      'completed',
      `Claim approved by ${actor.name}. Recovery contact details unlocked for claimant.`,
    );
    await store.saveReport(report);

    await store.saveNotifications([
      buildNotification({
        userId: claim.claimantId,
        type: 'claim_approved',
        title: `Claim approved for "${report.title}"`,
        message: `Your ownership claim was approved! You can now view the secure recovery contact details on the report.`,
        relatedReportId: report.id,
        relatedClaimId: claim.id,
      }),
    ]);
  } else {
    report.updatedAt = now;
    await store.saveReport(report);

    await store.saveNotifications([
      buildNotification({
        userId: claim.claimantId,
        type: 'claim_rejected',
        title: `Claim not approved for "${report.title}"`,
        message: reviewerNote
          ? `Your claim was declined: ${reviewerNote}`
          : 'Your ownership claim was declined by the reviewer. Contact details remain private.',
        relatedReportId: report.id,
        relatedClaimId: claim.id,
      }),
    ]);
  }

  return { claim, report };
}
