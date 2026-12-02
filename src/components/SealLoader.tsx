import { motion } from 'motion/react';

interface SealLoaderProps {
  label?: string;
  compact?: boolean;
}

export function SealLoader({ label = 'Loading...', compact = false }: SealLoaderProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center ${
        compact ? 'py-4 gap-2' : 'py-12 gap-3.5'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="relative flex items-center justify-center w-10 h-10">
        <motion.span
          className="absolute inset-0 rounded-full border-2 border-slate-200"
          aria-hidden="true"
        />
        <motion.span
          className="absolute inset-0 rounded-full border-2 border-transparent border-t-teal-700 border-r-teal-700/40"
          animate={{ rotate: 360 }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
          aria-hidden="true"
        />
        <motion.span
          className="w-2 h-2 rounded-full bg-slate-900"
          animate={{ scale: [0.85, 1.15, 0.85], opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden="true"
        />
      </div>
      {label && <p className="text-xs font-medium text-slate-500 tracking-wide">{label}</p>}
    </div>
  );
}
