import { randomUUID } from 'node:crypto';
import { MatchRecord, NotificationRecord, NotificationType, Report } from '../types.js';

export function buildNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedReportId?: string;
  relatedClaimId?: string;
}): NotificationRecord {
  return {
    id: `notif_${randomUUID().slice(0, 8)}`,
    userId: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    relatedReportId: params.relatedReportId,
    relatedClaimId: params.relatedClaimId,
    read: false,
    createdAt: new Date().toISOString(),
  };
}

export function buildMatchNotifications(
  lostReport: Report,
  foundReport: Report,
  match: MatchRecord,
): NotificationRecord[] {
  const notifications: NotificationRecord[] = [];

  notifications.push(
    buildNotification({
      userId: lostReport.reporterId,
      type: 'match',
      title: `Potential match (${match.score}% indicative)`,
      message: `A found item "${foundReport.title}" near ${foundReport.locationZone} may match your lost "${lostReport.title}". Review and submit a claim with private details.`,
      relatedReportId: foundReport.id,
    }),
  );

  if (foundReport.reporterId !== lostReport.reporterId) {
    notifications.push(
      buildNotification({
        userId: foundReport.reporterId,
        type: 'match',
        title: `Possible owner report (${match.score}% indicative)`,
        message: `A lost report "${lostReport.title}" near ${lostReport.locationZone} may match the "${foundReport.title}" you found.`,
        relatedReportId: lostReport.id,
      }),
    );
  }

  return notifications;
}
