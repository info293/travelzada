'use client'

/** The "quest" shown while AI Search works: 4 steps that light up as the real work finishes. */
import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, Loader2, Plane } from 'lucide-react'

const FUN = ['Packing your bags… 🧳', 'Asking the locals… 🗣️', 'Checking the weather… ☀️', 'Comparing hotels… 🛏️', 'Finding hidden gems… 💎', 'Almost there… ✨']

export default function QuestLoader({ step, catalogSize, prompt }: { step: number; catalogSize?: number; prompt: string }) {
  const reduce = useReducedMotion()
  const [fun, setFun] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setFun((i) => (i + 1) % FUN.length), 1800)
    return () => clearInterval(t)
  }, [])

  const steps = [
    { icon: '✨', label: 'Reading your wishes' },
    { icon: '🔍', label: `Scanning ${catalogSize ? `${catalogSize} ` : 'our '}handpicked trips` },
    { icon: '✈️', label: 'Checking live flight prices' },
    { icon: '🎯', label: 'Revealing your perfect match' },
  ]
  const pct = Math.min(100, ((step + 0.6) / steps.length) * 100)

  return (
    <div className="mx-auto w-full max-w-xl" role="status" aria-live="polite">
      <p className="mb-5 line-clamp-2 text-center text-sm italic text-white/70">“{prompt}”</p>

      {/* Flight path progress */}
      <div className="relative mb-7 h-10">
        <div className="absolute left-0 right-0 top-1/2 h-0 -translate-y-1/2 border-t-2 border-dashed border-white/20" />
        <motion.div className="absolute left-0 top-1/2 h-0.5 -translate-y-1/2 bg-gradient-to-r from-[#C9A0AC] to-[#D4AF37]" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: reduce ? 0 : 0.8, ease: 'easeOut' }} />
        <motion.div className="absolute top-1/2 -translate-y-1/2" initial={{ left: 0 }} animate={{ left: `calc(${pct}% - 18px)` }} transition={{ duration: reduce ? 0 : 0.8, ease: 'easeOut' }}>
          <motion.span
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D4AF37] text-[#2A0910] shadow-lg shadow-[#D4AF37]/40"
            animate={reduce ? undefined : { y: [0, -4, 0] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <Plane className="h-4 w-4 rotate-45" />
          </motion.span>
        </motion.div>
        <span className="absolute -right-1 top-1/2 -translate-y-1/2 text-xl">🏝️</span>
      </div>

      <ol className="space-y-2.5">
        {steps.map((s, i) => {
          const done = i < step
          const active = i === step
          return (
            <motion.li
              key={s.label}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: done || active ? 1 : 0.45, x: 0 }}
              transition={{ delay: reduce ? 0 : i * 0.08 }}
              className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${active ? 'border-[#D4AF37]/60 bg-white/10' : 'border-white/10 bg-white/[0.04]'}`}
            >
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base ${done ? 'bg-emerald-500 text-white' : active ? 'bg-[#D4AF37]/20' : 'bg-white/10'}`}>
                {done ? <Check className="h-4 w-4" strokeWidth={3} /> : s.icon}
              </span>
              <span className={`flex-1 text-sm font-semibold ${active ? 'text-white' : 'text-white/80'}`}>{s.label}</span>
              {active && <Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" />}
            </motion.li>
          )
        })}
      </ol>
      <motion.p key={fun} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-5 text-center text-sm text-white/70">
        {FUN[fun]}
      </motion.p>
    </div>
  )
}
