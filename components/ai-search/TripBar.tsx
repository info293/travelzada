'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, BedDouble, CalendarDays, MapPin, Minus, Pencil, Plane, Plus, Users, X } from 'lucide-react'
import { ORIGIN_CITIES, POPULAR_ORIGINS, findOriginCity } from '@/lib/travelSearch/places'
import type { Cabin, TripIntent } from '@/lib/travelSearch/types'
import { niceDate, tomorrowYmd, travellersText } from './format'

const nightsBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000)
const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)

function Chip({ icon, children, assumed, onClick }: { icon: React.ReactNode; children: React.ReactNode; assumed?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
        assumed ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100' : 'border-gray-200 bg-white text-gray-800 hover:border-bordeaux-300'
      }`}
      title={assumed ? 'We assumed this — click to change' : 'Click to change'}
    >
      <span className="shrink-0 text-gray-400">{icon}</span>
      <span className="truncate">{children}</span>
      {assumed && <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-amber-700">assumed</span>}
    </button>
  )
}

/** "Flying from?" — shown when we could not tell the departure city */
export function OriginPicker({ onPick }: { onPick: (o: { city: string; iata: string }) => void }) {
  const [text, setText] = useState('')
  const pick = (value: string) => {
    const c = findOriginCity(value)
    if (c) onPick({ city: c.city, iata: c.iata })
  }
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <Plane className="h-4 w-4" /> Where are you flying from?
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {POPULAR_ORIGINS.map((c) => (
          <button key={c.iata} type="button" onClick={() => onPick({ city: c.city, iata: c.iata })} className="rounded-full border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-800 hover:border-bordeaux-400">
            {c.city}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          pick(text)
        }}
      >
        <input list="ai-search-origins" value={text} onChange={(e) => setText(e.target.value)} placeholder="Other city…" className="min-w-0 flex-1 rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm outline-none focus:border-bordeaux-400" />
        <button type="submit" disabled={!findOriginCity(text)} className="rounded-xl bg-bordeaux-600 px-4 text-sm font-semibold text-white disabled:opacity-40">
          Go
        </button>
      </form>
      <OriginList />
    </div>
  )
}

function OriginList() {
  return (
    <datalist id="ai-search-origins">
      {ORIGIN_CITIES.map((c) => (
        <option key={c.iata} value={c.city}>{`${c.city} (${c.iata})`}</option>
      ))}
    </datalist>
  )
}

/** What we understood, as chips. Clicking any chip opens the editor. */
export default function TripBar({ intent, onChange, busy }: { intent: TripIntent; onChange: (patch: Partial<TripIntent>) => void; busy?: boolean }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(intent)
  const [originText, setOriginText] = useState(intent.origin?.city || '')

  useEffect(() => {
    if (!editing) {
      setDraft(intent)
      setOriginText(intent.origin?.city || '')
    }
  }, [intent, editing])

  const open = () => setEditing(true)
  const hotelBits = [
    intent.hotelType === 'villa' ? 'Villa' : intent.hotelType === 'resort' ? 'Resort' : '',
    intent.hotelStars.length ? `${intent.hotelStars.join('/')}★` : '',
    ...intent.hotelWishes.slice(0, 2),
  ].filter(Boolean)

  const apply = () => {
    const origin = findOriginCity(originText)
    const nights = draft.returnDate ? Math.max(1, nightsBetween(draft.departDate, draft.returnDate)) : draft.nights
    onChange({
      origin: origin ? { city: origin.city, iata: origin.iata } : draft.origin,
      originAssumed: origin ? false : draft.originAssumed,
      departDate: draft.departDate,
      returnDate: draft.returnDate,
      nights,
      datesAssumed: draft.departDate !== intent.departDate || draft.returnDate !== intent.returnDate ? false : intent.datesAssumed,
      adults: draft.adults,
      children: draft.children,
      childAges: Array.from({ length: draft.children }, (_, i) => draft.childAges[i] ?? 8),
      hotelStars: draft.hotelStars,
      hotelType: draft.hotelType,
      nonstop: draft.nonstop,
      cabin: draft.cabin,
    })
    setEditing(false)
  }

  const set = (patch: Partial<TripIntent>) => setDraft((d) => ({ ...d, ...patch }))
  const stepper = (label: string, value: number, min: number, max: number, onSet: (n: number) => void) => (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 py-2">
      <span className="text-sm text-gray-700">{label}</span>
      <span className="flex items-center gap-2">
        <button type="button" disabled={value <= min} onClick={() => onSet(value - 1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-300 disabled:opacity-30" aria-label={`Fewer ${label}`}>
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-5 text-center font-semibold tabular-nums">{value}</span>
        <button type="button" disabled={value >= max} onClick={() => onSet(value + 1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-300 disabled:opacity-30" aria-label={`More ${label}`}>
          <Plus className="h-3.5 w-3.5" />
        </button>
      </span>
    </div>
  )

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Chip icon={<Plane className="h-4 w-4" />} assumed={intent.originAssumed} onClick={open}>
          {intent.origin ? `${intent.origin.city} (${intent.origin.iata})` : 'From ?'} <ArrowRight className="mx-0.5 inline h-3.5 w-3.5 text-gray-400" />{' '}
          {intent.destination ? `${intent.destination.name}${intent.destination.iata ? ` (${intent.destination.iata})` : ''}` : 'Anywhere'}
        </Chip>
        <Chip icon={<CalendarDays className="h-4 w-4" />} assumed={intent.datesAssumed} onClick={open}>
          {niceDate(intent.departDate)}
          {intent.returnDate ? ` – ${niceDate(intent.returnDate)}` : ' · one way'} · {intent.nights}N
        </Chip>
        <Chip icon={<Users className="h-4 w-4" />} onClick={open}>
          {travellersText(intent.adults, intent.children)}
        </Chip>
        {hotelBits.length > 0 && (
          <Chip icon={<BedDouble className="h-4 w-4" />} onClick={open}>
            {hotelBits.join(' · ')}
          </Chip>
        )}
        {(intent.nonstop || intent.cabin !== 'economy') && (
          <Chip icon={<Plane className="h-4 w-4" />} onClick={open}>
            {[intent.nonstop ? 'Non-stop' : '', intent.cabin !== 'economy' ? intent.cabin[0].toUpperCase() + intent.cabin.slice(1) : ''].filter(Boolean).join(' · ')}
          </Chip>
        )}
        <button type="button" onClick={open} disabled={busy} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-bordeaux-700 hover:bg-bordeaux-50 disabled:opacity-50">
          <Pencil className="h-3.5 w-3.5" /> Edit trip
        </button>
      </div>

      {editing && (
        <div className="mt-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-lg sm:p-5">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-gray-900">Edit your trip</p>
            <button type="button" onClick={() => setEditing(false)} className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-gray-600">Flying from</span>
              <span className="flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 focus-within:border-bordeaux-400">
                <MapPin className="h-4 w-4 text-gray-400" />
                <input list="ai-search-origins" value={originText} onChange={(e) => setOriginText(e.target.value)} placeholder="Delhi, Mumbai…" className="w-full bg-transparent text-sm outline-none" />
              </span>
              {originText && !findOriginCity(originText) && <span className="mt-1 block text-xs text-amber-700">Pick a city from the list</span>}
              <OriginList />
            </label>
            <div className="block">
              <span className="mb-1 block text-xs font-semibold text-gray-600">Going to</span>
              <p className="rounded-xl border border-dashed border-gray-200 px-3 py-2 text-sm text-gray-600">
                {intent.destination ? intent.destination.name : 'Not set'} <span className="text-xs text-gray-400">— type a new search above to change</span>
              </p>
            </div>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-gray-600">Depart</span>
              <input
                type="date"
                min={tomorrowYmd()}
                value={draft.departDate}
                onChange={(e) => {
                  const dep = e.target.value
                  if (!dep) return
                  set({ departDate: dep, returnDate: draft.returnDate ? addDays(dep, draft.nights) : null })
                }}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-bordeaux-400"
              />
            </label>
            <label className="block">
              <span className="mb-1 flex items-center justify-between text-xs font-semibold text-gray-600">
                Return
                <span className="flex items-center gap-1.5 font-normal">
                  <input type="checkbox" checked={!draft.returnDate} onChange={(e) => set({ returnDate: e.target.checked ? null : addDays(draft.departDate, draft.nights) })} className="accent-bordeaux-600" />
                  One way
                </span>
              </span>
              <input
                type="date"
                min={addDays(draft.departDate, 1)}
                disabled={!draft.returnDate}
                value={draft.returnDate || ''}
                onChange={(e) => e.target.value && set({ returnDate: e.target.value, nights: nightsBetween(draft.departDate, e.target.value) })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-bordeaux-400 disabled:bg-gray-50 disabled:text-gray-400"
              />
            </label>
            {stepper('Adults', draft.adults, 1, 9, (n) => set({ adults: n }))}
            {stepper('Children (2–11)', draft.children, 0, 6, (n) => set({ children: n }))}
            <div>
              <span className="mb-1 block text-xs font-semibold text-gray-600">Hotel</span>
              <div className="flex flex-wrap gap-1.5">
                {[3, 4, 5].map((s) => {
                  const on = draft.hotelStars.includes(s)
                  return (
                    <button key={s} type="button" onClick={() => set({ hotelStars: on ? draft.hotelStars.filter((x) => x !== s) : [...draft.hotelStars, s].sort() })} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${on ? 'border-bordeaux-600 bg-bordeaux-600 text-white' : 'border-gray-200 text-gray-700'}`}>
                      {s}★
                    </button>
                  )
                })}
                <select value={draft.hotelType} onChange={(e) => set({ hotelType: e.target.value as TripIntent['hotelType'] })} className="rounded-full border border-gray-200 px-3 py-1.5 text-sm">
                  <option value="any">Any stay</option>
                  <option value="hotel">Hotel</option>
                  <option value="resort">Resort</option>
                  <option value="villa">Pool villa</option>
                </select>
              </div>
            </div>
            <div>
              <span className="mb-1 block text-xs font-semibold text-gray-600">Flights</span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 px-3 py-1.5 text-sm">
                  <input type="checkbox" checked={draft.nonstop} onChange={(e) => set({ nonstop: e.target.checked })} className="accent-bordeaux-600" /> Non-stop only
                </label>
                <select value={draft.cabin} onChange={(e) => set({ cabin: e.target.value as Cabin })} className="rounded-full border border-gray-200 px-3 py-1.5 text-sm">
                  <option value="economy">Economy</option>
                  <option value="premium">Premium economy</option>
                  <option value="business">Business</option>
                  <option value="first">First</option>
                </select>
              </div>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className="rounded-xl px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100">
              Cancel
            </button>
            <button type="button" onClick={apply} className="rounded-xl bg-bordeaux-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-bordeaux-700">
              Update results
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
