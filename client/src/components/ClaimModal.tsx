import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { PublicReport } from '../types';

interface Props {
  report: PublicReport;
  matchId?: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (identifyingDetail: string, matchId?: string) => Promise<void>;
}

export function ClaimModal({ report, matchId, submitting, onClose, onSubmit }: Props) {
  const [identifyingDetail, setIdentifyingDetail] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await onSubmit(identifyingDetail, matchId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit claim.');
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="claim-modal-title">
      <div className="modal">
        <div className="modal-header">
          <h3 id="claim-modal-title">Verify Ownership &amp; Submit Claim</h3>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <p style={{ marginTop: 0, fontSize: '0.92rem' }}>
          Claiming: <strong>{report.title}</strong> ({report.locationZone})
        </p>

        {report.verificationQuestions.length > 0 && (
          <div className="privacy-note" style={{ marginBottom: '1rem' }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.3rem' }}>
              <ShieldCheck size={15} /> Verification Prompts
            </strong>
            <ul style={{ margin: 0, paddingLeft: '1.15rem' }}>
              {report.verificationQuestions.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field">
            <label htmlFor="claim-detail">Private Identifying Detail</label>
            <textarea
              id="claim-detail"
              className="textarea"
              rows={3}
              required
              minLength={5}
              maxLength={500}
              placeholder="Provide specific details only the owner would know (e.g., sticker description, lock screen, contents inside)..."
              value={identifyingDetail}
              onChange={(e) => setIdentifyingDetail(e.target.value)}
            />
            <p className="field-hint">
              This detail is never shown publicly — only the finder or an authorized reviewer can see it.
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-emerald" disabled={submitting}>
              {submitting ? 'Submitting Claim…' : 'Submit Private Claim'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
