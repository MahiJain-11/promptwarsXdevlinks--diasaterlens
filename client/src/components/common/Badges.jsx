import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Sparkles, ShieldCheck, Loader2, Inbox } from 'lucide-react';

export function formatCategoryName(catId = '') {
  return String(catId)
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

export function formatRelativeDate(isoStr) {
  if (!isoStr) return '—';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PriorityBadge({ priority }) {
  const styles = {
    Critical: 'bg-red-50 text-red-700 border-red-200',
    High: 'bg-amber-50 text-amber-700 border-amber-200',
    Medium: 'bg-blue-50 text-blue-700 border-blue-200',
    Low: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  const dot = {
    Critical: 'bg-red-600',
    High: 'bg-amber-500',
    Medium: 'bg-blue-600',
    Low: 'bg-slate-400',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[priority] || styles.Medium}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot[priority] || dot.Medium}`} />
      {priority}
    </span>
  );
}

export function StatusBadge({ status }) {
  const map = {
    received: { label: 'Received', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
    under_review: { label: 'Under Review', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    clustered: { label: 'Clustered', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    action_assigned: { label: 'Action Assigned', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    resolved: { label: 'Resolved', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    proposed: { label: 'Proposed', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
    approved: { label: 'Approved', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    in_progress: { label: 'In Progress', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  };
  const cfg = map[status] || { label: status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function VerificationBadge({ verified, status }) {
  if (status === 'human_verified' || verified === true) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
        <ShieldCheck className="w-3.5 h-3.5" />
        Human Verified
      </span>
    );
  }
  if (status === 'dismissed') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
        Dismissed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
      <Sparkles className="w-3.5 h-3.5" />
      AI Hypothesis • Needs Verification
    </span>
  );
}

export function ConfidenceBadge({ level, score }) {
  const styles = {
    High: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Medium: 'bg-amber-50 text-amber-700 border-amber-200',
    Low: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold border tabular-nums ${styles[level] || styles.Medium}`}>
      {level} Confidence • {score}%
    </span>
  );
}

export function KpiCard({ title, value, subtitle, icon: Icon, tone = 'slate', onClick }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    blue: 'bg-blue-50 text-blue-700',
    red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    indigo: 'bg-indigo-50 text-indigo-700',
  };

  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`bg-white border border-slate-200 rounded-xl p-4 text-left transition-all ${
        onClick ? 'hover:border-blue-300 hover:shadow-sm cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{title}</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`p-2 rounded-lg shrink-0 ${tones[tone] || tones.slate}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
    </Comp>
  );
}

export function LoadingState({ label = 'Loading intelligence data...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-500">
      <Loader2 className="w-7 h-7 animate-spin text-blue-600 mb-3" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function EmptyState({ title = 'No matching records', description = 'Try adjusting your filters or resetting demo data.', action }) {
  return (
    <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center">
      <Inbox className="w-9 h-9 text-slate-400 mx-auto mb-3" />
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm">
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1 rounded-lg bg-white border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-100"
        >
          Retry
        </button>
      )}
    </div>
  );
}
