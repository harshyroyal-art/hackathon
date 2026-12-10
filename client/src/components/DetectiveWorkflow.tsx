import { CheckCircle2, Clock, AlertCircle, Sparkles } from 'lucide-react';
import { PublicReport, WorkflowStep } from '../types';

interface Props {
  report: PublicReport | null;
  geminiConfigured: boolean;
}

const DEFAULT_STEPS: WorkflowStep[] = [
  {
    step: 'intake',
    label: 'Intake',
    status: 'completed',
    detail: 'Validates report fields, extracts keywords, and structures attributes.',
    updatedAt: '',
  },
  {
    step: 'match_analysis',
    label: 'Match Analysis',
    status: 'completed',
    detail: 'Compares category, description, campus zone, and time window.',
    updatedAt: '',
  },
  {
    step: 'ownership_check',
    label: 'Ownership Check',
    status: 'pending',
    detail: 'Collects private identifying details and prepares reviewer prompts.',
    updatedAt: '',
  },
  {
    step: 'recovery',
    label: 'Recovery',
    status: 'pending',
    detail: 'Releases contact details only after explicit claim approval.',
    updatedAt: '',
  },
];

export function DetectiveWorkflow({ report, geminiConfigured }: Props) {
  const steps = report?.workflow || DEFAULT_STEPS;

  return (
    <section className="workflow-card" aria-label="Detective Workflow">
      <div className="workflow-header">
        <div>
          <strong>Detective Workflow</strong>{' '}
          <span style={{ color: 'var(--ink-muted)', fontSize: '0.88rem' }}>
            {report ? `— Tracking "${report.title}"` : '— Select any report to inspect live steps'}
          </span>
        </div>
        <span className="badge badge-status">
          <Sparkles size={13} aria-hidden="true" />
          {geminiConfigured ? 'Gemini AI + Deterministic Rules' : 'Deterministic Rules Active'}
        </span>
      </div>

      <div className="workflow-steps">
        {steps.map((s, idx) => (
          <div
            key={s.step}
            className={`wf-step ${s.status === 'completed' ? 'completed' : ''}`}
          >
            <div className="wf-step-title">
              <span>
                {idx + 1}. {s.label}
              </span>
              {s.status === 'completed' ? (
                <CheckCircle2 size={16} color="#0f766e" aria-label="Completed" />
              ) : s.status === 'failed' ? (
                <AlertCircle size={16} color="#b91c1c" aria-label="Failed" />
              ) : (
                <Clock size={16} color="#64748b" aria-label="Pending" />
              )}
            </div>
            <p className="wf-step-detail">{s.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
