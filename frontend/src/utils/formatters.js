import {
  EMPLOYMENT_TYPE_OPTIONS,
  WORKPLACE_TYPE_OPTIONS,
  EXPERIENCE_LEVEL_OPTIONS,
  APPLICATION_STATUS_OPTIONS,
  JOB_STATUS_OPTIONS,
} from './constants';

function findLabel(options, value) {
  const match = options.find((opt) => opt.value === value);
  return match ? match.label : value || '—';
}

export const formatEmploymentType = (v) => findLabel(EMPLOYMENT_TYPE_OPTIONS, v);
export const formatWorkplaceType = (v) => findLabel(WORKPLACE_TYPE_OPTIONS, v);
export const formatExperienceLevel = (v) => findLabel(EXPERIENCE_LEVEL_OPTIONS, v);
export const formatJobStatus = (v) => findLabel(JOB_STATUS_OPTIONS, v);
export const formatApplicationStatus = (v) => findLabel(APPLICATION_STATUS_OPTIONS, v);

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export function formatSalaryRange(salaryRange) {
  if (!salaryRange) return 'Not disclosed';
  const { minimum, maximum, currency = 'USD' } = salaryRange;
  if (minimum == null && maximum == null) return 'Not disclosed';
  const fmt = (n) => {
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
      }).format(n);
    } catch {
      return `${currency} ${n.toLocaleString()}`;
    }
  };
  if (minimum != null && maximum != null) return `${fmt(minimum)} – ${fmt(maximum)}`;
  if (minimum != null) return `From ${fmt(minimum)}`;
  return `Up to ${fmt(maximum)}`;
}

export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getInitials(name) {
  if (!name) return 'U';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function splitCommaList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function splitLines(value) {
  return String(value || '')
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}
