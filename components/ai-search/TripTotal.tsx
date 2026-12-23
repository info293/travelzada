'use client'

/** "Your trip total": package (or hotel) + the live flight they pick, the running total, a budget meter and Book. */
import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { BedDouble, Loader2, MessageCircle, Package, Plane, Share2 } from 'lucide-react'
import type { FlightOption, FlightSearchResult, HotelOption, PackageDetail, TripIntent } from '@/lib/travelSearch/types'
import { OriginPicker } from './TripBar'
import { duration, hhmm, inr, travellersText } from './format'

export type FlightPick = 'best' | 'cheapest' | 'fastest'

export function useCountUp(value: number, ms = 700) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    if (reduce) {
      setShown(value)
      return
    }
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms)
      setShown(Math.round(a + (value - a) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(tick)
      else from.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, ms, reduce])
  return shown
}

export function tripTotals(intent: TripIntent, pkg: PackageDetail | null, hotel: HotelOption | null, flight: FlightOption | null) {
  const travellers = intent.adults + intent.children
  const stay = pkg ? pkg.pricePerPerson * travellers : hotel ? hotel.totalPrice || hotel.pricePerNight * intent.nights : 0
  const fly = flight ? flight.price * travellers : 0
  return { travellers, stay, fly, total: stay + fly }
}

interface Props {
  intent: TripIntent
  pkg: PackageDetail | null
  hotel: HotelOption | null
  flights: { loading: boolean; data: FlightSearchResult | null }
  flight: FlightOption | null
  picks: Partial<Record<FlightPick, FlightOption>>
  onPickFlight: (f: FlightOption) => void
  onShowAllFlights: () => void
  onOrigin: (o: { city: string; iata: string }) => void
  onBook: () => void
  onAsk: () => void
  onShare: () => void
  shared?: boolean
  /** The package is a different length than the dates searched → re-price flights for its nights */
  onMatchNights?: (nights: number) => void
}

export default function TripTotal({ intent, pkg, hotel, flights, flight, picks, onPickFlight, onShowAllFlights, onOrigin, onBook, onAsk, onShare, shared, onMatchNights }: Props) {
  const { travellers, stay, fly, total } = tripTotals(intent, pkg, hotel, flight)
  const shownTotal = useCountUp(total)
  const status = flights.data?.status
  const budget = intent.budgetTotal
  const ratio = budget ? Math.min(1.25, total / budget) : 0
  const gap = budget ? budget - total : 0
  const pickLabel: Record<FlightPick, string> = { best: 'Best', cheapest: 'Cheapest', fastest: 'Fastest' }

  return (
    <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-xl shadow-bordeaux-900/5">
      <div className="bg-gradient-to-br from-[#2A0910] to-bordeaux-800 px-5 py-4 text-white">
        <p className="text-xs font-bold uppercase tracking-widest text-[#D4AF37]">Your trip total</p>
        <p className="mt-0.5 text-sm text-white/75">{travellersText(intent.adults, intent.children)} · {pkg ? pkg.nights : intent.nights} nights</p>
      </div>

      <div className="space-y-4 p-5">
        {/* Stay */}
        <Row
          icon={pkg ? <Package className="h-4 w-4" /> : <BedDouble className="h-4 w-4" />}
          title={pkg ? 'Package' : hotel ? 'Hotel' : 'Stay'}
          sub={pkg ? 'Hotels, transfers & sightseeing' : hotel ? hotel.name : 'Pick a hotel below'}
          value={stay ? inr(stay) : '—'}
          note={pkg ? `${inr(pkg.pricePerPerson)} × ${travellers}` : hotel ? `${inr(hotel.pricePerNight)} × ${intent.nights} nights` : undefined}
        />

        {/* Flights */}
        <div>
          <Row icon={<Plane className="h-4 w-4" />} title="Flights" sub={flights.data?.tripType === 'oneway' ? 'One way' : 'Round trip, live fare'} value={flight ? inr(fly) : flights.loading ? '' : '—'} note={flight ? `${inr(flight.price)} × ${travellers}` : undefined} />
          <div className="mt-2.5 pl-11">
            {flights.loading ? (
              <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Checking live fares…</p>
            ) : status === 'need_origin' ? (
              <div className="rounded-2xl bg-amber-50 p-3">
                <p className="mb-2 text-sm font-semibold text-amber-900">Where are you flying from?</p>
                <OriginPicker onPick={onOrigin} />
              </div>
            ) : flight ? (
              <>
                <div className="rounded-2xl border border-gray-200 p-3">
                  <div className="flex items-center gap-2">
                    {flight.airlineLogo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={flight.airlineLogo} alt="" className="h-6 w-6 object-contain" />
                    ) : (
                      <Plane className="h-5 w-5 text-gray-400" />
                    )}
                    <span className="truncate text-sm font-semibold text-gray-900">{flight.airlines.join(' + ')}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-gray-700">
                    {flight.depart.id} {hhmm(flight.depart.time)} → {flight.arrive.id} {hhmm(flight.arrive.time)}
                  </p>
                  <p className="text-xs text-gray-500">{flight.stops ? `${flight.stops} stop` : 'Non-stop'} · {duration(flight.durationMin)}</p>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(Object.keys(pickLabel) as FlightPick[]).map((k) =>
                    picks[k] ? (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onPickFlight(picks[k]!)}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${picks[k]!.id === flight.id ? 'bg-bordeaux-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                      >
                        {pickLabel[k]} · {inr(picks[k]!.price)}
                      </button>
                    ) : null,
                  )}
                </div>
                <button type="button" onClick={onShowAllFlights} className="mt-2 text-xs font-semibold text-bordeaux-700 hover:underline">
                  See all {flights.data?.flights.length} flights →
                </button>
              </>
            ) : (
              <p className="text-sm text-gray-500">
                {status === 'no_results' ? 'No flights on these dates — change dates above, or' : 'Live fares are not available right now —'} your expert adds today’s best fare.
              </p>
            )}
          </div>
        </div>

        {pkg && pkg.nights !== intent.nights && intent.returnDate && onMatchNights && !flights.loading && (
          <div className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
            Flights are for {intent.nights} nights, but this trip is <b>{pkg.nights} nights</b>.
            <button type="button" onClick={() => onMatchNights(pkg.nights)} className="mt-1 block font-bold text-bordeaux-700 hover:underline">
              Make my trip {pkg.nights} nights →
            </button>
          </div>
        )}

        {/* Total */}
        <div className="rounded-2xl bg-gray-50 p-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Estimated total</p>
              <p className="font-display text-4xl font-bold leading-tight text-gray-900">{inr(shownTotal)}</p>
            </div>
            <p className="pb-1 text-right text-xs text-gray-500">≈ {inr(Math.round(total / Math.max(1, travellers)))}<br />per person</p>
          </div>
          {!flight && !flights.loading && <p className="mt-1 text-xs text-gray-500">Flights not included yet</p>}

          {budget ? (
            <div className="mt-3">
              <div className="relative h-2.5 overflow-hidden rounded-full bg-gray-200">
                <motion.div
                  className={`h-full rounded-full ${gap >= 0 ? 'bg-emerald-500' : -gap <= budget * 0.1 ? 'bg-amber-400' : 'bg-red-500'}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${(ratio / 1.25) * 100}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                />
                <span className="absolute top-0 h-full w-0.5 bg-gray-900/60" style={{ left: `${100 / 1.25}%` }} title="Your budget" />
              </div>
              <p className={`mt-1.5 text-sm font-semibold ${gap >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                {gap >= 0 ? `🎉 ${inr(gap)} under your ${inr(budget)} budget` : `${inr(-gap)} over your ${inr(budget)} budget`}
              </p>
              {gap < 0 && picks.cheapest && flight && picks.cheapest.id !== flight.id && (
                <button type="button" onClick={() => onPickFlight(picks.cheapest!)} className="mt-1 text-xs font-semibold text-bordeaux-700 hover:underline">
                  Try the cheapest flight →
                </button>
              )}
            </div>
          ) : null}
        </div>

        <motion.button
          type="button"
          onClick={onBook}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] py-3.5 text-base font-bold text-white shadow-lg shadow-[#25D366]/30 hover:bg-[#1fb857]"
        >
          <MessageCircle className="h-5 w-5" /> Book this trip on WhatsApp
        </motion.button>
        <div className="flex gap-2">
          <button type="button" onClick={onAsk} className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-semibold text-gray-700 hover:border-bordeaux-300">
            Ask a question
          </button>
          <button type="button" onClick={onShare} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm font-semibold text-gray-700 hover:border-bordeaux-300">
            <Share2 className="h-4 w-4" /> {shared ? 'Link copied!' : 'Share'}
          </button>
        </div>
        <p className="text-center text-xs text-gray-500">Free · no payment now · a real expert confirms every price</p>
      </div>
    </div>
  )
}

function Row({ icon, title, sub, value, note }: { icon: React.ReactNode; title: string; sub: string; value: string; note?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-bordeaux-50 text-bordeaux-700">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-gray-900">{title}</p>
        <p className="truncate text-xs text-gray-500">{sub}</p>
      </div>
      <div className="text-right">
        <p className="text-sm font-bold text-gray-900">{value}</p>
        {note && <p className="text-[11px] text-gray-400">{note}</p>}
      </div>
    </div>
  )
}

/** Phone: always-visible total + Book */
export function MobileBookBar({ total, onBook }: { total: number; onBook: () => void }) {
  const shown = useCountUp(total)
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-xl items-center gap-3">
        <div className="flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Trip total</p>
          <p className="font-display text-2xl font-bold leading-none text-gray-900">{inr(shown)}</p>
        </div>
        <button type="button" onClick={onBook} className="inline-flex items-center gap-2 rounded-2xl bg-[#25D366] px-5 py-3 font-bold text-white shadow-lg">
          <MessageCircle className="h-5 w-5" /> Book
        </button>
      </div>
    </div>
  )
}
