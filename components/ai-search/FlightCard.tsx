'use client'

import { useState } from 'react'
import { ChevronDown, Leaf, MessageCircle, Plane } from 'lucide-react'
import type { FlightOption } from '@/lib/travelSearch/types'
import { dayDiff, duration, hhmm, inr, niceDate } from './format'

export type FlightBadge = 'best' | 'cheapest' | 'fastest'
const BADGE: Record<FlightBadge, { label: string; cls: string }> = {
  best: { label: 'Best overall', cls: 'bg-bordeaux-600 text-white' },
  cheapest: { label: 'Cheapest', cls: 'bg-emerald-600 text-white' },
  fastest: { label: 'Fastest', cls: 'bg-sky-600 text-white' },
}

export default function FlightCard({
  flight,
  badges,
  roundTrip,
  travellers,
  onBook,
  actionLabel,
  selected,
}: {
  flight: FlightOption
  badges: FlightBadge[]
  roundTrip: boolean
  travellers: number
  onBook: (f: FlightOption) => void
  /** e.g. "Choose this flight" when the card is used as a picker */
  actionLabel?: string
  selected?: boolean
}) {
  const [open, setOpen] = useState(false)
  const plus = dayDiff(flight.depart.time, flight.arrive.time)
  const stopsText =
    flight.stops === 0
      ? 'Non-stop'
      : `${flight.stops} stop${flight.stops > 1 ? 's' : ''} · ${flight.layovers.map((l) => `${l.id}${l.durationMin ? ` ${duration(l.durationMin)}` : ''}`).join(', ')}`

  return (
    <article className={`rounded-2xl border bg-white transition-shadow hover:shadow-md ${selected ? 'border-emerald-500 ring-2 ring-emerald-500/30' : badges.includes('best') ? 'border-bordeaux-200' : 'border-gray-200'}`}>
      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {flight.airlineLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={flight.airlineLogo} alt="" className="h-8 w-8 shrink-0 rounded-md object-contain" loading="lazy" />
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-500">
                <Plane className="h-4 w-4" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">{flight.airlines.join(' + ') || 'Airline'}</p>
              <p className="truncate text-xs text-gray-500">{flight.segments.map((s) => s.flightNumber).filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-1">
            {badges.map((b) => (
              <span key={b} className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${BADGE[b].cls}`}>{BADGE[b].label}</span>
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <div className="text-left">
            <p className="text-xl font-bold tabular-nums text-gray-900">{hhmm(flight.depart.time)}</p>
            <p className="text-xs font-semibold text-gray-500">{flight.depart.id}</p>
          </div>
          <div className="flex-1 px-1 text-center">
            <p className="text-xs text-gray-500">{duration(flight.durationMin)}</p>
            <div className="relative my-1 h-px bg-gray-300">
              {flight.layovers.map((l, i) => (
                <span key={i} className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-amber-500" style={{ left: `${((i + 1) / (flight.layovers.length + 1)) * 100}%` }} />
              ))}
              <Plane className="absolute -right-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            </div>
            <p className={`text-xs ${flight.stops === 0 ? 'font-semibold text-emerald-700' : 'text-amber-700'}`}>{stopsText}</p>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold tabular-nums text-gray-900">
              {hhmm(flight.arrive.time)}
              {plus > 0 && <sup className="ml-0.5 text-xs font-semibold text-amber-600">+{plus}</sup>}
            </p>
            <p className="text-xs font-semibold text-gray-500">{flight.arrive.id}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-gray-100 pt-3">
          <div>
            <p className="text-lg font-bold text-gray-900">
              {inr(flight.price)} <span className="text-xs font-normal text-gray-500">per adult · {roundTrip ? 'round trip' : 'one way'}</span>
            </p>
            {travellers > 1 && <p className="text-xs text-gray-500">≈ {inr(flight.price * travellers)} for {travellers} travellers</p>}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100">
              Details <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            <button type="button" onClick={() => onBook(flight)} className="inline-flex items-center gap-1.5 rounded-xl bg-bordeaux-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-bordeaux-700">
              {actionLabel ? (selected ? '✓ Selected' : actionLabel) : <><MessageCircle className="h-4 w-4" /> Book via expert</>}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div className="border-t border-gray-100 bg-gray-50/70 px-4 py-3 sm:px-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Outbound · {niceDate(flight.depart.time)}</p>
          <ol className="space-y-2.5">
            {flight.segments.map((s, i) => (
              <li key={i}>
                <div className="flex items-start gap-3 text-sm">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-bordeaux-500" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-gray-900">
                      {hhmm(s.from.time)} {s.from.name} ({s.from.id}) → {hhmm(s.to.time)} {s.to.name} ({s.to.id})
                    </p>
                    <p className="text-xs text-gray-500">
                      {[s.airline, s.flightNumber, duration(s.durationMin), s.airplane, s.legroom ? `${s.legroom} legroom` : ''].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
                {flight.layovers[i] && (
                  <p className={`ml-5 mt-2 rounded-md px-2 py-1 text-xs ${flight.layovers[i].overnight ? 'bg-amber-100 text-amber-900' : 'bg-white text-gray-600'}`}>
                    {duration(flight.layovers[i].durationMin)} layover in {flight.layovers[i].name}
                    {flight.layovers[i].overnight ? ' · overnight' : ''}
                  </p>
                )}
              </li>
            ))}
          </ol>
          {roundTrip && <p className="mt-3 text-xs text-gray-500">Price includes the return flight. Our expert confirms the return timing with you.</p>}
          {typeof flight.emissionsDiffPercent === 'number' && flight.emissionsDiffPercent < 0 && (
            <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-emerald-700">
              <Leaf className="h-3.5 w-3.5" /> {Math.abs(flight.emissionsDiffPercent)}% lower CO₂ than typical
            </p>
          )}
        </div>
      )}
    </article>
  )
}
