import type { CountryCode } from '../types';

interface CountryFlagProps {
  country: CountryCode;
  className?: string;
}

export function CountryFlag({ country, className = 'w-5 h-3.5' }: CountryFlagProps) {
  if (country === 'Netherlands') {
    return (
      <svg viewBox="0 0 24 16" className={`rounded-[2px] border border-slate-200 shrink-0 ${className}`} aria-hidden="true">
        <rect width="24" height="5.33" y="0" fill="#AE1C28" />
        <rect width="24" height="5.34" y="5.33" fill="#FFFFFF" />
        <rect width="24" height="5.33" y="10.67" fill="#21468B" />
      </svg>
    );
  }

  if (country === 'Germany') {
    return (
      <svg viewBox="0 0 24 16" className={`rounded-[2px] border border-slate-200 shrink-0 ${className}`} aria-hidden="true">
        <rect width="24" height="5.33" y="0" fill="#111827" />
        <rect width="24" height="5.34" y="5.33" fill="#DC2626" />
        <rect width="24" height="5.33" y="10.67" fill="#FACC15" />
      </svg>
    );
  }

  if (country === 'UK') {
    return (
      <svg viewBox="0 0 24 16" className={`rounded-[2px] border border-slate-200 shrink-0 ${className}`} aria-hidden="true">
        <rect width="24" height="16" fill="#012169" />
        <path d="M0 0L24 16M24 0L0 16" stroke="#FFFFFF" strokeWidth="3" />
        <path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.4" />
        <path d="M12 0V16M0 8H24" stroke="#FFFFFF" strokeWidth="4.5" />
        <path d="M12 0V16M0 8H24" stroke="#C8102E" strokeWidth="2.5" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 16" className={`rounded-[2px] border border-slate-200 shrink-0 ${className}`} aria-hidden="true">
      <rect width="24" height="16" fill="#FFFFFF" />
      <rect width="24" height="2.2" y="0" fill="#B22234" />
      <rect width="24" height="2.2" y="4.6" fill="#B22234" />
      <rect width="24" height="2.2" y="9.2" fill="#B22234" />
      <rect width="24" height="2.2" y="13.8" fill="#B22234" />
      <rect width="10.5" height="9" y="0" fill="#3C3B6E" />
    </svg>
  );
}
