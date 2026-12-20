import { AnimatedCounter } from '../ui/MotionPrimitives';

/**
 * Reusable layered metric panel with animated numeric counter and soft glow accent.
 * Designed for real API-backed KPI values across Candidate, Recruiter, and Admin views.
 */
export function AnimatedMetricPanel({
  label,
  value,
  suffix = '',
  helper,
  icon: Icon,
  variant = 'light',
  className = '',
}) {
  const isDark = variant === 'dark';

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border p-5 transition-all duration-300 hover:-translate-y-0.5 ${
        isDark
          ? 'border-white/15 bg-white/[0.06] text-white shadow-[0_18px_40px_-20px_rgba(0,0,0,0.6)] backdrop-blur-md hover:border-[#A7A5FF]/40'
          : 'border-slate-200/90 bg-white text-[#0B1020] shadow-[0_14px_34px_-22px_rgba(11,16,32,0.2)] hover:border-[#BDD4FF] hover:shadow-[0_18px_42px_-20px_rgba(53,99,246,0.22)]'
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full blur-2xl transition-opacity duration-300 group-hover:opacity-100 ${
          isDark ? 'bg-[#3563F6]/25 opacity-60' : 'bg-[#DDEAFF]/70 opacity-40'
        }`}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p
            className={`text-xs font-medium uppercase tracking-wider ${
              isDark ? 'text-slate-300/80' : 'text-slate-500'
            }`}
          >
            {label}
          </p>
          <p
            className={`mt-2 text-3xl font-bold tracking-tight tabular-nums ${
              isDark ? 'text-white' : 'text-[#0B1020]'
            }`}
          >
            {typeof value === 'number' ? <AnimatedCounter value={value} /> : value}
            {suffix}
          </p>
          {helper && (
            <p className={`mt-1 text-xs ${isDark ? 'text-slate-300/75' : 'text-slate-500'}`}>
              {helper}
            </p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isDark ? 'bg-[#3563F6]/25 text-[#DDEAFF]' : 'bg-[#EEF3FF] text-[#3563F6]'
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}
