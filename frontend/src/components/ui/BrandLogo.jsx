export function BrandLogo({ dark = false, size = 'md' }) {
  const box = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const text = size === 'sm' ? 'text-base' : 'text-[19px]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        className={`${box} shrink-0 rounded-[9px] shadow-xs`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="tiq-logo-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3563F6" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="64" height="64" rx="15" ry="15" fill="url(#tiq-logo-grad)" />
        <path
          d="M29.5 14l2.7 9.8a5.5 5.5 0 0 0 3.9 3.9L46 30.5l-9.9 2.8a5.5 5.5 0 0 0-3.9 3.9L29.5 47l-2.8-9.8a5.5 5.5 0 0 0-3.9-3.9L13 30.5l9.8-2.8a5.5 5.5 0 0 0 3.9-3.9z"
          fill="#FFFFFF"
        />
        <path
          d="M47 13v7M43.5 16.5h7"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="48" cy="46" r="2.8" fill="#A7A5FF" />
      </svg>
      <span className={`${text} font-bold tracking-tight ${dark ? 'text-white' : 'text-[#10172A]'}`}>
        Talent<span className={dark ? 'text-[#A7A5FF]' : 'text-[#3563F6]'}>IQ</span>
      </span>
    </span>
  );
}
