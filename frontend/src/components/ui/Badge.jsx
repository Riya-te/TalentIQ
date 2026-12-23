const TONES = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
};

export function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
        TONES[tone] || TONES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}

const JOB_TONES = {
  draft: 'amber',
  published: 'green',
  closed: 'red',
  archived: 'neutral',
};

const APP_TONES = {
  submitted: 'blue',
  under_review: 'indigo',
  shortlisted: 'amber',
  interview: 'blue',
  hired: 'green',
  rejected: 'red',
  withdrawn: 'neutral',
};

const USER_TONES = {
  active: 'green',
  suspended: 'red',
  inactive: 'neutral',
  pending: 'amber',
  accepted: 'green',
  revoked: 'red',
  expired: 'neutral',
};

const LABELS = {
  draft: 'Draft',
  published: 'Published',
  closed: 'Closed',
  archived: 'Archived',
  submitted: 'Applied',
  under_review: 'Under Review',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  hired: 'Selected',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  active: 'Active',
  suspended: 'Suspended',
  inactive: 'Inactive',
  pending: 'Pending',
  accepted: 'Accepted',
  revoked: 'Revoked',
  expired: 'Expired',
};

export function StatusBadge({ status, type = 'application' }) {
  const map = type === 'job' ? JOB_TONES : type === 'user' ? USER_TONES : APP_TONES;
  return <Badge tone={map[status] || 'neutral'}>{LABELS[status] || status || '—'}</Badge>;
}
