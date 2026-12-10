import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Eye,
  Lock,
  MapPin,
  PlusCircle,
  Search,
  Shield,
  Sparkles,
  Unlock,
  XCircle,
} from 'lucide-react';
import {
  createReport,
  decideClaim,
  fetchClaims,
  fetchMatches,
  fetchMeta,
  fetchNotifications,
  fetchReports,
  getDemoUserId,
  markNotificationRead,
  setBearerToken,
  setDemoUserId,
  submitClaim,
} from './api';
import { ClaimModal } from './components/ClaimModal';
import { DetectiveWorkflow } from './components/DetectiveWorkflow';
import { ReportModal } from './components/ReportModal';
import {
  isFirebaseClientConfigured,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuth,
} from './firebaseClient';
import {
  ClaimItem,
  MatchRecord,
  MetaResponse,
  NotificationItem,
  PublicReport,
  ReportType,
} from './types';

type ActiveTab = 'reports' | 'matches' | 'claims' | 'notifications';

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function App() {
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [reports, setReports] = useState<PublicReport[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('reports');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const [reportModalType, setReportModalType] = useState<ReportType | null>(null);
  const [claimTarget, setClaimTarget] = useState<{
    report: PublicReport;
    matchId?: string;
  } | null>(null);
  const [demoUid, setDemoUid] = useState<string>(getDemoUserId());

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const metaData = await fetchMeta();
      setMeta(metaData);

      const [repRes, matchRes] = await Promise.all([
        fetchReports({ type: typeFilter, category: categoryFilter, q: searchQuery }),
        fetchMatches(),
      ]);
      setReports(repRes.reports);
      setMatches(matchRes.matches);

      if (metaData.currentUser) {
        const [claimRes, notifRes] = await Promise.all([
          fetchClaims(),
          fetchNotifications(),
        ]);
        setClaims(claimRes.claims);
        setNotifications(notifRes.notifications);
      } else {
        setClaims([]);
        setNotifications([]);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load data.');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, categoryFilter, searchQuery]);

  useEffect(() => {
    if (!isFirebaseClientConfigured) return;
    return subscribeAuth((_user, token) => {
      setBearerToken(token);
      loadAll();
    });
  }, [loadAll]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedReportId) || reports[0] || null,
    [reports, selectedReportId],
  );

  const reportById = useMemo(
    () => new Map(reports.map((r) => [r.id, r])),
    [reports],
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const handleDemoUserChange = (uid: string) => {
    setDemoUserId(uid);
    setDemoUid(uid);
    loadAll();
  };

  const handleCreateReport = async (formData: FormData) => {
    setSubmitting(true);
    try {
      const res = await createReport(formData);
      setReportModalType(null);
      setSelectedReportId(res.report.id);
      setSuccessBanner(
        res.matches.length > 0
          ? `Report "${res.report.title}" submitted! Detective found ${res.matches.length} potential match(es).`
          : `Report "${res.report.title}" submitted and indexed for future matches.`,
      );
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitClaim = async (identifyingDetail: string, matchId?: string) => {
    if (!claimTarget) return;
    setSubmitting(true);
    try {
      await submitClaim(claimTarget.report.id, { identifyingDetail, matchId });
      setClaimTarget(null);
      setSuccessBanner(
        'Private ownership claim submitted. Contact details remain hidden until the finder or reviewer approves.',
      );
      setActiveTab('claims');
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecideClaim = async (
    claimId: string,
    decision: 'approved' | 'rejected',
  ) => {
    setSubmitting(true);
    setErrorBanner(null);
    try {
      await decideClaim(claimId, decision);
      setSuccessBanner(
        decision === 'approved'
          ? 'Claim approved! Recovery contact details are now unlocked for the claimant.'
          : 'Claim rejected. Contact details remain private.',
      );
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update claim.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
      );
    } catch {
      // ignore transient error
    }
  };

  const caps = meta?.capabilities;

  return (
    <div>
      {/* Honest Demo / Production Banner */}
      {caps && (
        <div className="demo-banner" role="status">
          <div className="container demo-banner-inner">
            <div>
              {caps.mode === 'demo' ? (
                <>
                  <strong>Demo Mode Active:</strong> Using in-memory campus sample data &amp;
                  deterministic matching{' '}
                  {caps.geminiConfigured ? '(Gemini AI enabled)' : '(Gemini API key not set)'}.
                  Data resets on server restart.
                </>
              ) : (
                <>
                  <strong>Production Mode:</strong> Firestore{' '}
                  {caps.firestoreConfigured ? 'Connected' : 'Off'} • Gemini{' '}
                  {caps.geminiConfigured ? 'Connected' : 'Off'} • GCS{' '}
                  {caps.gcsConfigured ? 'Connected' : 'Off'}
                </>
              )}
            </div>

            {caps.mode === 'demo' && meta?.demoUsers && meta.demoUsers.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <label htmlFor="demo-user-select" style={{ fontWeight: 700 }}>
                  Active Demo Persona:
                </label>
                <select
                  id="demo-user-select"
                  className="select"
                  style={{ width: 'auto', padding: '0.25rem 0.5rem', fontSize: '0.82rem' }}
                  value={demoUid}
                  onChange={(e) => handleDemoUserChange(e.target.value)}
                >
                  {meta.demoUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Header */}
      <header className="site-header">
        <div className="container header-inner">
          <div className="brand">
            <div className="brand-icon" aria-hidden="true">
              <Search size={20} />
            </div>
            <div>
              <h1 className="brand-title">TraceBack</h1>
              <p className="brand-subtitle">The Lost &amp; Found Detective</p>
            </div>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="btn btn-amber"
              onClick={() => setReportModalType('lost')}
            >
              <PlusCircle size={16} aria-hidden="true" />
              Report Lost Item
            </button>
            <button
              type="button"
              className="btn btn-emerald"
              onClick={() => setReportModalType('found')}
            >
              <PlusCircle size={16} aria-hidden="true" />
              Report Found Item
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setActiveTab('notifications')}
              aria-label={`Notifications (${unreadCount} unread)`}
            >
              <Bell size={16} aria-hidden="true" />
              <span>{unreadCount}</span>
            </button>

            {caps?.mode === 'production' && isFirebaseClientConfigured && (
              meta?.currentUser ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => signOutFirebase().then(() => setBearerToken(null))}
                >
                  Sign Out ({meta.currentUser.name})
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => signInWithGoogle()}
                >
                  Sign In with Google
                </button>
              )
            )}
          </div>
        </div>
      </header>

      <main className="container">
        {/* Landing / Explainer Hero */}
        <section className="hero" aria-label="How TraceBack works">
          <div className="hero-grid">
            <div>
              <h2>Reconnect lost campus belongings in minutes — safely.</h2>
              <p>
                TraceBack pairs lost and found reports using category, description, campus zone,
                time window, and optional Gemini AI analysis — while keeping private contact details
                locked until ownership is verified.
              </p>
              <div className="hero-cta">
                <button
                  type="button"
                  className="btn btn-amber"
                  onClick={() => setReportModalType('lost')}
                >
                  I Lost Something
                </button>
                <button
                  type="button"
                  className="btn btn-emerald"
                  onClick={() => setReportModalType('found')}
                >
                  I Found Something
                </button>
              </div>
            </div>

            <div className="steps-mini">
              <div className="step-mini-row">
                <span className="step-num">1</span>
                <span>Submit a Lost or Found report with approximate zone &amp; time.</span>
              </div>
              <div className="step-mini-row">
                <span className="step-num">2</span>
                <span>Detective scores potential matches with clear explanations.</span>
              </div>
              <div className="step-mini-row">
                <span className="step-num">3</span>
                <span>Owner submits private identifying details for verification.</span>
              </div>
              <div className="step-mini-row">
                <span className="step-num">4</span>
                <span>Finder/reviewer approves claim to unlock recovery contact.</span>
              </div>
            </div>
          </div>
        </section>

        {/* Alerts */}
        {errorBanner && (
          <div className="alert alert-error" role="alert">
            <span>{errorBanner}</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setErrorBanner(null)}
            >
              Dismiss
            </button>
          </div>
        )}
        {successBanner && (
          <div className="alert alert-success" role="status">
            <span>{successBanner}</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setSuccessBanner(null)}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Detective Workflow Visualizer */}
        <DetectiveWorkflow
          report={selectedReport}
          geminiConfigured={Boolean(caps?.geminiConfigured)}
        />

        {/* Navigation Tabs */}
        <nav className="tabs" aria-label="Dashboard sections">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'reports' ? 'active' : ''}`}
            onClick={() => setActiveTab('reports')}
          >
            Reports Board ({reports.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'matches' ? 'active' : ''}`}
            onClick={() => setActiveTab('matches')}
          >
            <Sparkles size={15} aria-hidden="true" />
            Potential Matches ({matches.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'claims' ? 'active' : ''}`}
            onClick={() => setActiveTab('claims')}
          >
            <Shield size={15} aria-hidden="true" />
            Claims &amp; Verification ({claims.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'notifications' ? 'active' : ''}`}
            onClick={() => setActiveTab('notifications')}
          >
            <Bell size={15} aria-hidden="true" />
            Notifications ({unreadCount} unread)
          </button>
        </nav>

        {/* Tab 1: Reports Board */}
        {activeTab === 'reports' && (
          <>
            <div className="filter-bar">
              <input
                type="search"
                className="input"
                aria-label="Search reports"
                placeholder="Search by item name, description, tag, or campus zone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <select
                className="select"
                aria-label="Filter by report type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="all">All Types</option>
                <option value="lost">Lost Only</option>
                <option value="found">Found Only</option>
              </select>
              <select
                className="select"
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">All Categories</option>
                {(meta?.categories || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="empty-state">Loading campus reports…</div>
            ) : reports.length === 0 ? (
              <div className="empty-state">
                No reports match your current filters. Try clearing the search or submit a new
                report.
              </div>
            ) : (
              <div className="cards-grid">
                {reports.map((r) => (
                  <article key={r.id} className="card">
                    <div className="card-top">
                      <span className={`badge ${r.type === 'lost' ? 'badge-lost' : 'badge-found'}`}>
                        {r.type}
                      </span>
                      <span
                        className={`badge ${
                          r.status === 'matched'
                            ? 'badge-matched'
                            : r.status === 'recovered'
                              ? 'badge-recovered'
                              : 'badge-status'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>

                    <h3 className="card-title">{r.title}</h3>

                    <div className="card-meta">
                      <span>
                        <MapPin size={14} aria-hidden="true" /> {r.locationZone}
                      </span>
                      <span>
                        <Clock size={14} aria-hidden="true" /> {formatDateTime(r.eventDateTime)}
                      </span>
                    </div>

                    {r.imageUrl && (
                      <img src={r.imageUrl} alt={r.title} className="card-img" />
                    )}

                    <p className="card-desc">{r.description}</p>

                    <div className="tags-row">
                      <span className="tag">{r.category}</span>
                      {r.extractedTags.slice(0, 4).map((t) => (
                        <span key={t} className="tag">
                          #{t}
                        </span>
                      ))}
                    </div>

                    {r.canViewContact && r.contactInfo ? (
                      <div className="contact-box">
                        <strong style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Unlock size={14} aria-hidden="true" /> Authorized Recovery Contact:
                        </strong>
                        <span className="mono">{r.contactInfo}</span>
                      </div>
                    ) : (
                      <div className="privacy-note">
                        <Lock size={13} style={{ verticalAlign: 'middle' }} aria-hidden="true" />{' '}
                        Contact details hidden until a claim is approved.
                      </div>
                    )}

                    <div className="card-actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setSelectedReportId(r.id)}
                      >
                        <Eye size={14} aria-hidden="true" />
                        Inspect Workflow
                      </button>

                      {!r.isOwner && r.status !== 'recovered' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setClaimTarget({ report: r })}
                        >
                          <Shield size={14} aria-hidden="true" />
                          Submit Claim
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {/* Tab 2: Potential Matches */}
        {activeTab === 'matches' && (
          <section aria-label="Potential Matches">
            <div className="privacy-note" style={{ marginBottom: '1rem' }}>
              <strong>Note:</strong> Match scores are indicative only and never prove ownership.
              Always verify private identifying details before releasing contact information.
            </div>
            {matches.length === 0 ? (
              <div className="empty-state">
                No potential matches detected yet. Submit a Lost or Found report to trigger the
                Matching Agent.
              </div>
            ) : (
              <div className="cards-grid">
                {matches.map((m) => {
                  const lost = reportById.get(m.lostReportId);
                  const found = reportById.get(m.foundReportId);
                  return (
                    <article key={m.id} className="card">
                      <div className="card-top">
                        <span className="badge badge-matched mono">
                          {m.score}% Indicative Match
                        </span>
                        <span className="badge badge-status">
                          {m.aiAssisted ? 'Gemini + Rules' : 'Deterministic'}
                        </span>
                      </div>

                      <div>
                        <p style={{ margin: '0.2rem 0', fontSize: '0.88rem' }}>
                          <strong>Lost:</strong> {lost?.title || m.lostReportId}
                        </p>
                        <p style={{ margin: '0.2rem 0', fontSize: '0.88rem' }}>
                          <strong>Found:</strong> {found?.title || m.foundReportId}
                        </p>
                      </div>

                      <div className="tags-row">
                        <span className="tag">Category: {m.breakdown.category}</span>
                        <span className="tag">Keywords: {m.breakdown.text}</span>
                        <span className="tag">Zone: {m.breakdown.location}</span>
                        <span className="tag">Time: {m.breakdown.timing}</span>
                        {m.aiAssisted && (
                          <span className="tag">Gemini: {m.breakdown.aiSemantic}</span>
                        )}
                      </div>

                      <ul style={{ margin: '0.25rem 0', paddingLeft: '1.15rem', fontSize: '0.84rem' }}>
                        {m.reasons.map((reason, idx) => (
                          <li key={idx}>{reason}</li>
                        ))}
                      </ul>

                      <div className="card-actions">
                        {found && !found.isOwner && found.status !== 'recovered' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => setClaimTarget({ report: found, matchId: m.id })}
                          >
                            Claim Found Item
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab 3: Claims & Verification */}
        {activeTab === 'claims' && (
          <section aria-label="Claims and Verification">
            {claims.length === 0 ? (
              <div className="empty-state">
                No claims to display for your account yet. Submit a claim on a found item or switch
                demo personas to test two-party verification.
              </div>
            ) : (
              <div className="cards-grid">
                {claims.map((c) => (
                  <article key={c.id} className="card">
                    <div className="card-top">
                      <span
                        className={`badge ${
                          c.status === 'approved'
                            ? 'badge-recovered'
                            : c.status === 'rejected'
                              ? 'badge-rejected'
                              : 'badge-lost'
                        }`}
                      >
                        {c.status}
                      </span>
                      <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        {c.id}
                      </span>
                    </div>

                    <h3 className="card-title">{c.reportTitle || c.reportId}</h3>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
                      Claimant: <strong>{c.claimantName}</strong> • {formatDateTime(c.createdAt)}
                    </p>

                    <div className="privacy-note">
                      <strong>Private Identifying Detail:</strong>
                      <p style={{ margin: '0.25rem 0 0', color: 'var(--ink)' }}>
                        {c.identifyingDetail}
                      </p>
                    </div>

                    {c.canReview && c.status === 'pending' && (
                      <div className="card-actions">
                        <button
                          type="button"
                          className="btn btn-emerald btn-sm"
                          disabled={submitting}
                          onClick={() => handleDecideClaim(c.id, 'approved')}
                        >
                          <Check size={14} aria-hidden="true" />
                          Approve &amp; Release Contact
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          disabled={submitting}
                          onClick={() => handleDecideClaim(c.id, 'rejected')}
                        >
                          <XCircle size={14} aria-hidden="true" />
                          Reject
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab 4: Notifications */}
        {activeTab === 'notifications' && (
          <section aria-label="In-App Notifications">
            {notifications.length === 0 ? (
              <div className="empty-state">No notifications yet for this user.</div>
            ) : (
              <div style={{ display: 'grid', gap: '0.75rem', marginBottom: '2rem' }}>
                {notifications.map((n) => (
                  <article
                    key={n.id}
                    className="card"
                    style={{
                      borderLeft: n.read ? '1px solid var(--border)' : '4px solid var(--primary)',
                    }}
                  >
                    <div className="card-top">
                      <strong>{n.title}</strong>
                      <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        {formatDateTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="card-desc">{n.message}</p>
                    <div className="card-actions">
                      {!n.read && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleMarkRead(n.id)}
                        >
                          Mark as Read
                        </button>
                      )}
                      {n.relatedReportId && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setSelectedReportId(n.relatedReportId!);
                            setActiveTab('reports');
                          }}
                        >
                          View Report
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="container footer">
        <span>TraceBack — The Lost &amp; Found Detective</span>
        <span>
          Privacy-first campus recovery • Scores are indicative only •{' '}
          {caps?.mode === 'demo' ? 'Demo Mode' : 'Cloud Production Mode'}
        </span>
      </footer>

      {reportModalType && (
        <ReportModal
          initialType={reportModalType}
          categories={meta?.categories || ['Electronics', 'Other']}
          campusZones={meta?.campusZones || ['Main Library']}
          submitting={submitting}
          onClose={() => setReportModalType(null)}
          onSubmit={handleCreateReport}
        />
      )}

      {claimTarget && (
        <ClaimModal
          report={claimTarget.report}
          matchId={claimTarget.matchId}
          submitting={submitting}
          onClose={() => setClaimTarget(null)}
          onSubmit={handleSubmitClaim}
        />
      )}
    </div>
  );
}

export default App;
