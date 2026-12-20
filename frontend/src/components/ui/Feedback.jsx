import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { AnimatedCounter } from './MotionPrimitives';

export function Spinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 py-14 text-slate-500">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-xs">
        <Loader2 className="h-5 w-5 animate-spin text-[#3563F6]" />
      </div>
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`animate-pulse rounded-md bg-slate-200/80 ${className}`} />;
}

export function ListSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-4">
            <div className="w-2/3 space-y-2.5">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3.5 w-3/4" />
            </div>
            <Skeleton className="h-6 w-20 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-gradient-to-b from-white to-[#F5F7FC] px-6 py-12 text-center">
      <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#DDEAFF] bg-[#EEF3FF] text-[#3563F6] shadow-xs">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-[#0B1020]">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Unable to load data', message, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/60 px-6 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-[#0B1020]">{title}</h3>
      {message && <p className="mt-1 max-w-md text-sm text-slate-600">{message}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-4">
          <RefreshCw className="h-3.5 w-3.5" />
          Try again
        </Button>
      )}
    </div>
  );
}

export function StatCard({ label, value, helper, icon: Icon, tone = 'blue', dark = false }) {
  const iconStyles = {
    blue: dark ? 'bg-[#3563F6]/25 text-[#DDEAFF]' : 'bg-[#EEF3FF] text-[#3563F6]',
    green: dark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 text-emerald-600',
    amber: dark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-50 text-amber-600',
    slate: dark ? 'bg-white/10 text-slate-200' : 'bg-slate-100 text-slate-700',
  };

  const accentBar = {
    blue: 'from-[#3563F6] to-[#A7A5FF]',
    green: 'from-emerald-500 to-teal-400',
    amber: 'from-amber-400 to-orange-400',
    slate: 'from-[#121B35] to-slate-400',
  };

  return (
    <div
      className={`group relative overflow-hidden rounded-xl border p-5 transition-all duration-200 hover:-translate-y-0.5 ${
        dark
          ? 'border-white/12 bg-white/[0.06] text-white backdrop-blur-md hover:border-white/25'
          : 'border-slate-200/90 bg-white shadow-[0_6px_24px_-16px_rgba(11,16,32,0.22)] hover:border-blue-200 hover:shadow-[0_12px_30px_-14px_rgba(53,99,246,0.22)]'
      }`}
    >
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r opacity-85 ${accentBar[tone] || accentBar.blue}`}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-[11px] font-semibold uppercase tracking-wider ${dark ? 'text-slate-300' : 'text-slate-500'}`}>
            {label}
          </p>
          <p className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${dark ? 'text-white' : 'text-[#0B1020]'}`}>
            <AnimatedCounter value={value} />
          </p>
          {helper && (
            <p className={`mt-1 truncate text-xs ${dark ? 'text-slate-300/80' : 'text-slate-500'}`}>
              {helper}
            </p>
          )}
        </div>
        {Icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconStyles[tone] || iconStyles.blue}`}>
            <Icon className="h-4.5 w-4.5" />
          </div>
        )}
      </div>
    </div>
  );
}
