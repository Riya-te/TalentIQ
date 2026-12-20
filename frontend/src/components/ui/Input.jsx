export function Input({ label, id, error, helperText, className = '', required, ...props }) {
  const inputId = id || props.name;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-slate-700">
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
        </label>
      )}
      <input
        id={inputId}
        required={required}
        className={`block h-10 w-full rounded-xl border bg-white/95 px-3.5 text-sm text-[#0B1020] placeholder:text-slate-400 transition-all duration-200 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500 ${
          error
            ? 'border-rose-400 focus:border-rose-500 focus:shadow-[0_0_0_4px_rgba(244,63,94,0.14)]'
            : 'border-slate-300/90 hover:border-slate-400 focus:border-[#3563F6] focus:bg-white focus:shadow-[0_0_0_4px_rgba(53,99,246,0.14)]'
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="mt-1 text-xs text-rose-600">{error}</p>
      ) : helperText ? (
        <p className="mt-1 text-xs text-slate-500">{helperText}</p>
      ) : null}
    </div>
  );
}
