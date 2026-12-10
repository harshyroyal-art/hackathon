import {
  ClaimItem,
  MatchRecord,
  MetaResponse,
  NotificationItem,
  PublicReport,
} from './types';

let activeDemoUserId = 'demo-student-a';
let activeBearerToken: string | null = null;

export function setDemoUserId(uid: string): void {
  activeDemoUserId = uid;
}

export function getDemoUserId(): string {
  return activeDemoUserId;
}

export function setBearerToken(token: string | null): void {
  activeBearerToken = token;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (activeBearerToken) {
    headers.set('Authorization', `Bearer ${activeBearerToken}`);
  } else {
    headers.set('x-demo-user', activeDemoUserId);
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detailMsg = Array.isArray(data.details)
      ? data.details.map((d: { message: string }) => d.message).join(' ')
      : '';
    throw new Error(detailMsg || data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function fetchMeta(): Promise<MetaResponse> {
  return apiFetch<MetaResponse>('/api/meta');
}

export function fetchReports(params?: {
  type?: string;
  category?: string;
  q?: string;
}): Promise<{ reports: PublicReport[] }> {
  const qs = new URLSearchParams();
  if (params?.type && params.type !== 'all') qs.set('type', params.type);
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.q) qs.set('q', params.q);
  const query = qs.toString();
  return apiFetch<{ reports: PublicReport[] }>(`/api/reports${query ? `?${query}` : ''}`);
}

export function createReport(formData: FormData): Promise<{
  report: PublicReport;
  matches: MatchRecord[];
}> {
  return apiFetch('/api/reports', {
    method: 'POST',
    body: formData,
  });
}

export function fetchMatches(): Promise<{ matches: MatchRecord[] }> {
  return apiFetch<{ matches: MatchRecord[] }>('/api/matches');
}

export function fetchClaims(): Promise<{ claims: ClaimItem[] }> {
  return apiFetch<{ claims: ClaimItem[] }>('/api/claims');
}

export function submitClaim(
  reportId: string,
  payload: { identifyingDetail: string; matchId?: string },
): Promise<{ claim: ClaimItem }> {
  return apiFetch(`/api/reports/${encodeURIComponent(reportId)}/claims`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function decideClaim(
  claimId: string,
  decision: 'approved' | 'rejected',
  reviewerNote?: string,
): Promise<{ claim: ClaimItem; report: PublicReport }> {
  return apiFetch(`/api/claims/${encodeURIComponent(claimId)}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, reviewerNote }),
  });
}

export function fetchNotifications(): Promise<{ notifications: NotificationItem[] }> {
  return apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
}

export function markNotificationRead(id: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
  });
}
