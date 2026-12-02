import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Handshake, Loader2 } from 'lucide-react';

interface WelcomePageProps {
  onEnterHome: () => void;
}

const ORBIT_NODES = [
  {
    code: '+31',
    name: 'NL',
    pos: 'left-1 top-6 sm:left-2 sm:top-8',
    accent: 'border-orange-200 text-orange-700',
    bar: 'bg-orange-500',
    delay: 0,
  },
  {
    code: '+44',
    name: 'UK',
    pos: 'right-1 top-6 sm:right-2 sm:top-8',
    accent: 'border-blue-200 text-blue-700',
    bar: 'bg-blue-600',
    delay: 0.5,
  },
  {
    code: '+49',
    name: 'DE',
    pos: 'right-1 bottom-6 sm:right-2 sm:bottom-8',
    accent: 'border-amber-200 text-amber-700',
    bar: 'bg-amber-500',
    delay: 1.0,
  },
  {
    code: '+1',
    name: 'USA',
    pos: 'left-1 bottom-6 sm:left-2 sm:bottom-8',
    accent: 'border-teal-200 text-teal-700',
    bar: 'bg-teal-600',
    delay: 1.5,
  },
] as const;

export function WelcomePage({ onEnterHome }: WelcomePageProps) {
  const [entering, setEntering] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleEnter = () => {
    if (entering) return;
    setEntering(true);
    timerRef.current = window.setTimeout(() => {
      onEnterHome();
    }, 320);
  };

  return (
    <section
      id="welcome"
      className="relative min-h-[calc(100vh-8.5rem)] flex items-center overflow-hidden bg-gradient-to-br from-teal-50/85 via-white to-sky-50/85 px-4 sm:px-6 py-10 sm:py-16"
    >
      {/* Subtle Ambient Color Fields (Compositor-Only Transforms) */}
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1, 1.08, 1], opacity: [0.45, 0.68, 0.45] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-teal-300/25 blur-3xl"
      />
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1.06, 0.98, 1.06], opacity: [0.4, 0.65, 0.4] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -bottom-24 -right-20 w-[28rem] h-[28rem] rounded-full bg-sky-300/25 blur-3xl"
      />
      <motion.div
        aria-hidden="true"
        animate={{ scale: [0.96, 1.05, 0.96], opacity: [0.25, 0.48, 0.25] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-amber-200/25 blur-3xl"
      />

      <div className="relative z-10 max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 items-center gap-12 lg:gap-8">
        {/* Left: Minimal Typography & Direct CTA (No Country Prices) */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6 text-center lg:text-left"
        >
          <h1
            className="font-display font-extrabold tracking-tight leading-none bg-gradient-to-r from-slate-900 via-teal-800 to-blue-900 bg-clip-text text-transparent"
            style={{ fontSize: 'clamp(3.25rem, 6vw, 5.25rem)' }}
          >
            SEAL
          </h1>

          <p
            className="text-base sm:text-lg text-slate-600 mt-4 leading-relaxed max-w-md mx-auto lg:mx-0"
            style={{ textWrap: 'balance' }}
          >
            Buy your Zuno Connect numbers across the USA, UK, Germany, and the Netherlands.
          </p>

          <div className="mt-8 flex items-center justify-center lg:justify-start">
            <motion.button
              type="button"
              onClick={handleEnter}
              disabled={entering}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-teal-700 via-emerald-700 to-teal-800 rounded-xl hover:from-teal-600 hover:to-emerald-700 transition-all shadow-lg shadow-teal-900/15 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-85"
            >
              {entering ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Opening Home...</span>
                </>
              ) : (
                <>
                  <span>Enter Home</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </motion.button>
          </div>
        </motion.div>

        {/* Right: Kinetic Animated Loader & Connection Sculpture (No Images) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6 flex flex-col items-center justify-center"
        >
          <div className="relative w-72 h-72 sm:w-88 sm:h-88 flex items-center justify-center">
            <motion.div
              aria-hidden="true"
              animate={{ scale: [0.95, 1.04, 0.95], opacity: [0.55, 0.85, 0.55] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute inset-6 rounded-full bg-gradient-to-tr from-teal-200/45 via-sky-200/35 to-amber-200/40 blur-xl"
            />

            <div
              aria-hidden="true"
              className="absolute inset-4 rounded-full border border-slate-200/80"
            />

            <motion.svg
              viewBox="0 0 200 200"
              className="absolute inset-2 w-[calc(100%-1rem)] h-[calc(100%-1rem)]"
              animate={{ rotate: 360 }}
              transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="sealOrbitA" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#0f766e" />
                  <stop offset="50%" stopColor="#0284c7" />
                  <stop offset="100%" stopColor="#f97316" />
                </linearGradient>
              </defs>
              <circle
                cx="100"
                cy="100"
                r="92"
                fill="none"
                stroke="url(#sealOrbitA)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="110 75 45 90"
                opacity="0.85"
              />
            </motion.svg>

            <motion.svg
              viewBox="0 0 200 200"
              className="absolute inset-10 w-[calc(100%-5rem)] h-[calc(100%-5rem)]"
              animate={{ rotate: -360 }}
              transition={{ duration: 10, repeat: Infinity, ease: 'linear' }}
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="sealOrbitB" x1="100%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#f59e0b" />
                  <stop offset="50%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
              </defs>
              <circle
                cx="100"
                cy="100"
                r="88"
                fill="none"
                stroke="url(#sealOrbitB)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray="130 140"
                opacity="0.9"
              />
            </motion.svg>

            <motion.svg
              viewBox="0 0 120 120"
              className="absolute w-32 h-32 sm:w-36 sm:h-36"
              animate={{ rotate: 360 }}
              transition={{ duration: 2.1, repeat: Infinity, ease: 'linear' }}
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r="54"
                fill="none"
                stroke="#0f766e"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="70 270"
              />
            </motion.svg>

            <motion.div
              animate={{ y: [-3, 3, -3] }}
              transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
              className="relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-white/95 border border-slate-200/90 shadow-xl shadow-teal-900/10 flex flex-col items-center justify-center gap-1.5"
            >
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-600 to-sky-600 flex items-center justify-center text-white shadow-sm">
                <Handshake className="w-6 h-6" />
              </div>
              <span className="font-display text-xs font-bold tracking-tight text-slate-900">
                Zuno Connect
              </span>
            </motion.div>

            {ORBIT_NODES.map((node) => (
              <motion.div
                key={node.code}
                animate={{ y: [-4, 4, -4] }}
                transition={{
                  duration: 3.4,
                  delay: node.delay,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className={`absolute ${node.pos} z-20 w-16 py-2 px-2.5 rounded-2xl bg-white/95 border shadow-md backdrop-blur-xs text-center ${node.accent}`}
              >
                <div className={`mx-auto mb-1 h-0.5 w-6 rounded-full ${node.bar}`} aria-hidden="true" />
                <div className="font-mono text-xs font-bold tabular-nums leading-tight">
                  {node.code}
                </div>
                <div className="text-[10px] font-medium text-slate-500">{node.name}</div>
              </motion.div>
            ))}
          </div>

          <div className="mt-4 w-56 sm:w-64 space-y-2">
            <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
              <motion.div
                aria-hidden="true"
                className="h-full w-1/2 rounded-full bg-gradient-to-r from-orange-500 via-teal-600 to-blue-600"
                animate={{ x: ['-100%', '200%'] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              />
            </div>
            <p className="text-center text-[11px] font-medium text-slate-500 tracking-wide">
              Instant virtual lines ready
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
