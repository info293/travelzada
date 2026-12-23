'use client'

/**
 * AI Search — one prompt → live flights, live hotels and our best-matching packages.
 *
 * 1. POST /api/ai-search/plan   (AI reads the prompt → TripIntent + matched packages)
 * 2. POST /api/ai-search/flights + /api/ai-search/hotels in parallel (live prices)
 * Editing the trip bar re-runs 2 (and re-matches packages without AI). Every "Book" opens the WhatsApp lead
 * sheet with what they picked, so the sales team sees the exact flight / hotel / package.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, ArrowRight, BedDouble, Loader2, MessageCircle, Package, Plane, RotateCcw, Search, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import type { FlightOption, FlightSearchResult, HotelOption, HotelSearchResult, TripIntent } from '@/lib/travelSearch/types'
import { HONEYPOT_FIELD } from '@/lib/spamGuard'
import MatchCard from '@/components/tailored-travel/smart/MatchCard'
import LeadSheet, { type LeadPackage } from '@/components/tailored-travel/smart/LeadSheet'
import { getPlannerSessionId, type PlannerMatch } from '@/components/tailored-travel/smart/shared'
import FlightCard, { type FlightBadge } from './FlightCard'
import HotelCard, { type HotelBadge } from './HotelCard'
import TripBar, { OriginPicker } from './TripBar'
import { checkedAgo, duration, inr, niceDate, travellersText } from './format'

const EXAMPLES = [
  'Delhi to Bali in March, 5 nights, private pool villa, under ₹1.5 lakh for two',
  'Mumbai to Phuket for our anniversary, 6 nights in February, 4-star beach resort',
  'Bangalore to Kashmir in January for snow, honeymoon, 5 nights',
  'Weekend in Goa from Pune next month, direct flights only',
]
const PLANNING_STEPS = ['Reading your trip…', 'Finding the right airports…', 'Matching our packages…']

interface PlanResponse {
  intent: TripIntent
  packages: PlannerMatch[]
  understood: string
  activityId: string | null
  liveMode: 'live' | 'sample' | 'off'
}
type Live<T> = { loading: boolean; data: T | null }
interface LeadState {
  heading: string
  subtitle?: string
  pkg?: LeadPackage | null
  selection: Record<string, unknown>
}

const errorFlights = (message: string): FlightSearchResult => ({ status: 'error', flights: [], tripType: 'round', fetchedAt: new Date().toISOString(), message })
const errorHotels = (message: string): HotelSearchResult => ({ status: 'error', hotels: [], fetchedAt: new Date().toISOString(), message })

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error || 'Something went wrong. Please try again.')
  return data as T
}

export default function AiSearch() {
  const [prompt, setPrompt] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [planning, setPlanning] = useState(false)
  const [stepIdx, setStepIdx] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [plan, setPlan] = useState<PlanResponse | null>(null)
  const [flights, setFlights] = useState<Live<FlightSearchResult>>({ loading: false, data: null })
  const [hotels, setHotels] = useState<Live<HotelSearchResult>>({ loading: false, data: null })
  const [flightSort, setFlightSort] = useState<'best' | 'cheapest' | 'fastest'>('best')
  const [hotelSort, setHotelSort] = useState<'recommended' | 'cheapest' | 'rating'>('recommended')
  const [allFlights, setAllFlights] = useState(false)
  const [allHotels, setAllHotels] = useState(false)
  const [lead, setLead] = useState<LeadState | null>(null)
  const runId = useRef(0)
  const resultsRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  /* ───────────── searching ───────────── */

  const runLive = useCallback((intent: TripIntent, activityId: string | null) => {
    const id = ++runId.current
    setAllFlights(false)
    setAllHotels(false)
    setFlights({ loading: true, data: null })
    setHotels({ loading: true, data: null })
    postJson<FlightSearchResult>('/api/ai-search/flights', { intent, activityId })
      .then((d) => id === runId.current && setFlights({ loading: false, data: d }))
      .catch((e) => id === runId.current && setFlights({ loading: false, data: errorFlights(e.message) }))
    postJson<HotelSearchResult>('/api/ai-search/hotels', { intent, activityId })
      .then((d) => id === runId.current && setHotels({ loading: false, data: d }))
      .catch((e) => id === runId.current && setHotels({ loading: false, data: errorHotels(e.message) }))
  }, [])

  const search = useCallback(
    async (text: string) => {
      const q = text.replace(/\s+/g, ' ').trim()
      if (q.length < 3 || planning) return
      setPrompt(q)
      setPlanning(true)
      setError(null)
      try {
        const data = await postJson<PlanResponse>('/api/ai-search/plan', { prompt: q, sessionId: getPlannerSessionId(), honeypot })
        setPlan(data)
        runLive(data.intent, data.activityId)
        try {
          const url = new URL(window.location.href)
          url.searchParams.set('q', q)
          window.history.replaceState(null, '', url.toString())
        } catch {}
        setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setPlanning(false)
      }
    },
    [planning, honeypot, runLive],
  )

  /** Trip bar edits: live prices again + re-match packages (no AI) */
  const refine = useCallback(
    async (patch: Partial<TripIntent>) => {
      if (!plan) return
      const intent = { ...plan.intent, ...patch }
      setPlan({ ...plan, intent })
      runLive(intent, plan.activityId)
      try {
        const data = await postJson<PlanResponse>('/api/ai-search/plan', { intent, sessionId: getPlannerSessionId() })
        setPlan((p) => (p ? { ...p, packages: data.packages, understood: data.understood, intent: { ...data.intent } } : p))
      } catch {
        /* keep the old packages */
      }
    },
    [plan, runLive],
  )

  // ?q=… (shared link / back button) → search on load
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q')
    if (q) search(q)
    else inputRef.current?.focus()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!planning) return
    setStepIdx(0)
    const t = setInterval(() => setStepIdx((i) => Math.min(i + 1, PLANNING_STEPS.length - 1)), 1600)
    return () => clearInterval(t)
  }, [planning])

  /* ───────────── derived ───────────── */

  const intent = plan?.intent || null
  const travellers = intent ? intent.adults + intent.children : 2
  const flightList = flights.data?.flights || []
  const hotelList = hotels.data?.hotels || []

  const flightBadges = useMemo(() => {
    const m = new Map<string, FlightBadge[]>()
    if (!flightList.length) return m
    const add = (id: string, b: FlightBadge) => m.set(id, [...(m.get(id) || []), b])
    const best = flightList.find((f) => f.best) || flightList[0]
    add(best.id, 'best')
    add([...flightList].sort((a, b) => a.price - b.price)[0].id, 'cheapest')
    add([...flightList].sort((a, b) => a.durationMin - b.durationMin)[0].id, 'fastest')
    return m
  }, [flightList])

  const sortedFlights = useMemo(() => {
    const list = [...flightList]
    if (flightSort === 'cheapest') list.sort((a, b) => a.price - b.price)
    if (flightSort === 'fastest') list.sort((a, b) => a.durationMin - b.durationMin)
    return list
  }, [flightList, flightSort])

  const hotelPicks = useMemo(() => {
    if (!hotelList.length) return { badges: new Map<string, HotelBadge[]>(), value: null as HotelOption | null }
    const m = new Map<string, HotelBadge[]>()
    const add = (id: string, b: HotelBadge) => m.set(id, [...(m.get(id) || []), b])
    // Best value = cheapest of the well-rated ones with enough reviews to trust the rating
    const trusted = hotelList.filter((h) => (h.rating || 0) >= 4.2 && (h.reviews || 0) >= 25)
    const good = trusted.length ? trusted : hotelList.filter((h) => (h.rating || 0) >= 4.2)
    const value = (good.length ? good : hotelList).reduce((a, b) => (b.pricePerNight < a.pricePerNight ? b : a))
    const rated = [...hotelList].filter((h) => (h.reviews || 0) >= 30).sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.reviews || 0) - (a.reviews || 0))[0]
    const cheapest = hotelList.reduce((a, b) => (b.pricePerNight < a.pricePerNight ? b : a))
    add(value.id, 'value')
    if (rated && rated.id !== value.id) add(rated.id, 'rated')
    if (cheapest.id !== value.id) add(cheapest.id, 'cheapest')
    return { badges: m, value }
  }, [hotelList])

  const sortedHotels = useMemo(() => {
    const list = [...hotelList]
    if (hotelSort === 'cheapest') list.sort((a, b) => a.pricePerNight - b.pricePerNight)
    if (hotelSort === 'rating') list.sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.reviews || 0) - (a.reviews || 0))
    return list
  }, [hotelList, hotelSort])

  const bestFlight = flightList.find((f) => flightBadges.get(f.id)?.includes('best')) || null
  const valueHotel = hotelPicks.value
  const topPackage = intent?.packageDestinations.length && plan?.packages[0] && plan.packages[0].score >= 55 ? plan.packages[0] : null

  /* ───────────── leads ───────────── */

  const tripLine = intent
    ? `${intent.origin ? intent.origin.city + ' → ' : ''}${intent.destination?.name || 'trip'}, ${niceDate(intent.departDate)}${intent.returnDate ? ` – ${niceDate(intent.returnDate)}` : ''}, ${travellersText(intent.adults, intent.children)}`
    : ''
  const flightLine = (f: FlightOption) => `${f.airlines.join(' + ')} ${f.depart.id}→${f.arrive.id} ${niceDate(f.depart.time)} ${f.depart.time.slice(11, 16)} (${f.stops ? `${f.stops} stop` : 'non-stop'}, ${inr(f.price)} per adult)`
  const hotelLine = (h: HotelOption) => `${h.name}, ${intent?.nights || ''} nights (${inr(h.pricePerNight)}/night)`
  const flightData = (f: FlightOption) => ({ airlines: f.airlines, flightNumbers: f.segments.map((s) => s.flightNumber), from: f.depart, to: f.arrive, stops: f.stops, durationMin: f.durationMin, pricePerAdult: f.price })
  const hotelData = (h: HotelOption) => ({ name: h.name, stars: h.stars, rating: h.rating, pricePerNight: h.pricePerNight, totalPrice: h.totalPrice, freeCancellation: h.freeCancellation, propertyToken: h.id })
  const tripData = () => (intent ? { origin: intent.origin, destination: intent.destination, departDate: intent.departDate, returnDate: intent.returnDate, nights: intent.nights, adults: intent.adults, children: intent.children, sample: !!(flights.data?.sample || hotels.data?.sample) } : {})

  const bookFlight = (f: FlightOption) =>
    setLead({ heading: 'Book this flight with an expert', subtitle: flightLine(f), selection: { kind: 'flight', summary: `${flightLine(f)} — ${tripLine}`, flight: flightData(f), trip: tripData() } })
  const bookHotel = (h: HotelOption) =>
    setLead({ heading: 'Book this hotel with an expert', subtitle: hotelLine(h), selection: { kind: 'hotel', summary: `${hotelLine(h)} — ${tripLine}`, hotel: hotelData(h), trip: tripData() } })
  const bookTrip = () =>
    setLead({
      heading: 'Book this trip with an expert',
      subtitle: [bestFlight ? flightLine(bestFlight) : '', valueHotel ? hotelLine(valueHotel) : ''].filter(Boolean).join(' + '),
      selection: {
        kind: 'trip',
        summary: [bestFlight ? flightLine(bestFlight) : '', valueHotel ? hotelLine(valueHotel) : '', tripLine].filter(Boolean).join(' + '),
        flight: bestFlight ? flightData(bestFlight) : null,
        hotel: valueHotel ? hotelData(valueHotel) : null,
        trip: tripData(),
      },
    })
  const bookPackage = (p: PlannerMatch) =>
    setLead({
      heading: 'Get this plan on WhatsApp',
      pkg: { id: p.id, name: p.name, destination: p.destination, nights: p.nights, pricePerPerson: p.pricePerPerson },
      selection: { kind: 'package', summary: `${p.name} — ${tripLine}`, packageId: p.id, flight: bestFlight ? flightData(bestFlight) : null, trip: tripData() },
    })
  const askExpert = () => setLead({ heading: 'Let an expert plan it', subtitle: 'Tell us how to reach you — we send today’s best fares and stays on WhatsApp.', selection: { kind: 'general', summary: tripLine || prompt, trip: tripData() } })

  const leadPrefs = intent
    ? { destinations: [intent.destination?.name || intent.packageDestinations[0]].filter(Boolean) as string[], nights: intent.nights, adults: intent.adults, occasion: intent.occasion }
    : null

  /* ───────────── render ───────────── */

  const sample = !!(flights.data?.sample || hotels.data?.sample)

  return (
    <div className="w-full">
      {/* Prompt */}
      <section className={`relative overflow-hidden bg-gradient-to-br from-bordeaux-800 via-bordeaux-700 to-bordeaux-600 text-white ${plan ? 'pb-8 pt-8' : 'pb-16 pt-12 sm:pb-24 sm:pt-20'}`}>
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="relative mx-auto max-w-3xl px-4 sm:px-6">
          {!plan && (
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                <Sparkles className="h-3.5 w-3.5" /> AI travel search
              </span>
              <h1 className="mt-4 text-3xl font-bold leading-tight sm:text-5xl">Say it like you’d tell a friend.</h1>
              <p className="mx-auto mt-3 max-w-xl text-base text-white/85 sm:text-lg">We find live flights, hotels and our best packages for your trip — in one search.</p>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              search(prompt)
            }}
            className={`${plan ? '' : 'mt-8'} rounded-3xl bg-white p-2 shadow-2xl shadow-black/20`}
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    search(prompt)
                  }
                }}
                rows={plan ? 1 : 2}
                maxLength={500}
                placeholder="e.g. Delhi to Bali in March for 5 nights, pool villa, under ₹1.5 lakh for two"
                className="min-h-[52px] w-full resize-none rounded-2xl bg-transparent px-3 py-3 text-base text-gray-900 placeholder-gray-400 outline-none sm:text-lg"
                aria-label="Describe your trip"
              />
              <button type="submit" disabled={planning || prompt.trim().length < 3} className="mb-1 mr-1 inline-flex h-12 shrink-0 items-center gap-2 rounded-2xl bg-bordeaux-600 px-4 font-semibold text-white shadow-lg hover:bg-bordeaux-700 disabled:opacity-50 sm:px-6">
                {planning ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
                <span className="hidden sm:inline">{planning ? 'Searching' : 'Search'}</span>
              </button>
            </div>
            <input type="text" name={HONEYPOT_FIELD} value={honeypot} onChange={(e) => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-px w-px opacity-0" />
          </form>
          {planning && <p className="mt-3 text-center text-sm text-white/90">{PLANNING_STEPS[stepIdx]}</p>}
          {error && (
            <p className="mt-3 flex items-center justify-center gap-1.5 text-sm text-amber-100">
              <AlertCircle className="h-4 w-4" /> {error}
            </p>
          )}
          {!plan && (
            <>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => search(ex)} disabled={planning} className="rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-left text-sm text-white/95 transition-colors hover:bg-white/20 disabled:opacity-60">
                    {ex}
                  </button>
                ))}
              </div>
              <ul className="mx-auto mt-10 grid max-w-2xl grid-cols-1 gap-3 text-sm text-white/90 sm:grid-cols-3">
                <li className="flex items-center gap-2"><Zap className="h-4 w-4 shrink-0" /> Live airline & hotel prices</li>
                <li className="flex items-center gap-2"><Package className="h-4 w-4 shrink-0" /> Our packages matched by AI</li>
                <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 shrink-0" /> A real expert books it for you</li>
              </ul>
            </>
          )}
        </div>
      </section>

      {plan && intent && (
        <div ref={resultsRef} className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-16 pt-6 sm:px-6">
          {/* What we understood */}
          <div className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Your trip</p>
            <TripBar intent={intent} onChange={refine} busy={flights.loading || hotels.loading} />
            {!intent.origin && <div className="mt-4"><OriginPicker onPick={(origin) => refine({ origin, originAssumed: false })} /></div>}
            {intent.unsupportedDestination && (
              <p className="mt-3 text-sm text-gray-600">
                We don’t have ready packages for <b>{intent.unsupportedDestination}</b> yet — but here are live flights and hotels, and our experts can still plan it for you.
              </p>
            )}
            {sample && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">Sample prices — test mode, not real fares</p>}
          </div>

          {/* At a glance */}
          {(bestFlight || valueHotel) && (
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto]">
              <div className="rounded-3xl bg-gradient-to-br from-gray-900 to-gray-800 p-5 text-white sm:p-6">
                <p className="text-xs font-semibold uppercase tracking-wide text-white/60">Our pick for you</p>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {bestFlight && (
                    <div className="rounded-2xl bg-white/10 p-3.5">
                      <p className="flex items-center gap-1.5 text-xs text-white/70"><Plane className="h-3.5 w-3.5" /> Flight</p>
                      <p className="mt-1 font-semibold">{bestFlight.airlines.join(' + ')} · {bestFlight.stops ? `${bestFlight.stops} stop` : 'Non-stop'} · {duration(bestFlight.durationMin)}</p>
                      <p className="text-sm text-white/80">{inr(bestFlight.price * travellers)} for {travellers} · {flights.data?.tripType === 'oneway' ? 'one way' : 'round trip'}</p>
                    </div>
                  )}
                  {valueHotel && (
                    <div className="rounded-2xl bg-white/10 p-3.5">
                      <p className="flex items-center gap-1.5 text-xs text-white/70"><BedDouble className="h-3.5 w-3.5" /> Stay</p>
                      <p className="mt-1 line-clamp-1 font-semibold">{valueHotel.name}</p>
                      <p className="text-sm text-white/80">{inr(valueHotel.totalPrice || valueHotel.pricePerNight * intent.nights)} for {intent.nights} nights{valueHotel.rating ? ` · ${valueHotel.rating.toFixed(1)}★ guests` : ''}</p>
                    </div>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs text-white/60">Estimated total</p>
                    <p className="text-2xl font-bold">
                      {inr((bestFlight ? bestFlight.price * travellers : 0) + (valueHotel ? valueHotel.totalPrice || valueHotel.pricePerNight * intent.nights : 0))}
                    </p>
                    <p className="text-xs text-white/60">{[bestFlight ? 'flights' : '', valueHotel ? 'hotel' : ''].filter(Boolean).join(' + ')} · {travellersText(intent.adults, intent.children)}</p>
                  </div>
                  <button type="button" onClick={bookTrip} className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 font-semibold text-gray-900 shadow-lg hover:bg-gray-100">
                    <MessageCircle className="h-5 w-5 text-[#25D366]" /> Book this trip
                  </button>
                </div>
              </div>
              {topPackage && (
                <div className="flex flex-col justify-between rounded-3xl border border-bordeaux-200 bg-bordeaux-50 p-5 lg:w-80">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-bordeaux-700">Or take our package</p>
                    <p className="mt-1 font-semibold text-gray-900">{topPackage.name}</p>
                    <p className="mt-1 text-sm text-gray-600">
                      {topPackage.nights} nights · hotel, transfers & sightseeing included · from {inr(topPackage.pricePerPerson)} per person
                    </p>
                    {bestFlight && (
                      <p className="mt-2 text-sm text-gray-800">
                        With flights ≈ <b>{inr(topPackage.pricePerPerson * travellers + bestFlight.price * travellers)}</b>
                      </p>
                    )}
                  </div>
                  <button type="button" onClick={() => bookPackage(topPackage)} className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-bordeaux-600 py-2.5 text-sm font-semibold text-white hover:bg-bordeaux-700">
                    Get this package <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Jump links */}
          <nav className="sticky top-16 z-20 -mx-4 mt-6 flex gap-2 overflow-x-auto bg-gray-50/95 px-4 py-2 backdrop-blur sm:top-20 sm:mx-0 sm:rounded-2xl sm:px-2">
            {[
              { id: 'flights', label: 'Flights', icon: Plane, n: flightList.length, loading: flights.loading },
              { id: 'hotels', label: 'Hotels', icon: BedDouble, n: hotelList.length, loading: hotels.loading },
              { id: 'packages', label: 'Packages', icon: Package, n: plan.packages.length, loading: false },
            ].map((s) => (
              <a key={s.id} href={`#${s.id}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-gray-700 hover:border-bordeaux-300">
                <s.icon className="h-4 w-4 text-bordeaux-600" /> {s.label}
                {s.loading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" /> : <span className="text-gray-400">{s.n}</span>}
              </a>
            ))}
          </nav>

          {/* Flights */}
          <section id="flights" className="mt-6 scroll-mt-36">
            <SectionHead
              icon={<Plane className="h-5 w-5" />}
              title={`Flights${intent.origin && intent.destination ? ` · ${intent.origin.city} → ${intent.destination.name}` : ''}`}
              note={flights.data?.status === 'ok' ? checkedAgo(flights.data.fetchedAt) : undefined}
              right={
                flightList.length > 1 ? (
                  <Segmented value={flightSort} onChange={setFlightSort} options={[{ id: 'best', label: 'Best' }, { id: 'cheapest', label: 'Cheapest' }, { id: 'fastest', label: 'Fastest' }]} />
                ) : undefined
              }
            />
            {flights.data?.insight?.level && flights.data.status === 'ok' && (
              <p className={`mb-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${flights.data.insight.level === 'low' ? 'bg-emerald-100 text-emerald-800' : flights.data.insight.level === 'high' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-700'}`}>
                Prices are {flights.data.insight.level} for these dates
                {flights.data.insight.typicalRange ? ` · usually ${inr(flights.data.insight.typicalRange[0])}–${inr(flights.data.insight.typicalRange[1])}` : ''}
              </p>
            )}
            {flights.loading ? (
              <Skeletons kind="flight" />
            ) : flights.data?.status === 'ok' ? (
              <div className="space-y-3">
                {(allFlights ? sortedFlights : sortedFlights.slice(0, 5)).map((f) => (
                  <FlightCard key={f.id} flight={f} badges={flightBadges.get(f.id) || []} roundTrip={flights.data?.tripType !== 'oneway'} travellers={travellers} onBook={bookFlight} />
                ))}
                {!allFlights && sortedFlights.length > 5 && <MoreButton onClick={() => setAllFlights(true)} label={`Show ${sortedFlights.length - 5} more flights`} />}
              </div>
            ) : (
              <LiveEmpty
                kind="flights"
                status={flights.data?.status}
                message={flights.data?.message}
                onExpert={askExpert}
                onRetry={() => runLive(intent, plan.activityId)}
                actions={
                  flights.data?.status === 'no_results'
                    ? [
                        ...(intent.nonstop ? [{ label: 'Allow stops', onClick: () => refine({ nonstop: false }) }] : []),
                        { label: 'Try 3 days later', onClick: () => refine(shiftDates(intent, 3)) },
                      ]
                    : []
                }
              />
            )}
          </section>

          {/* Hotels */}
          <section id="hotels" className="mt-10 scroll-mt-36">
            <SectionHead
              icon={<BedDouble className="h-5 w-5" />}
              title={`Stays${intent.destination ? ` in ${intent.destination.hotelArea || intent.destination.name}` : ''}`}
              note={hotels.data?.status === 'ok' ? `${niceDate(intent.departDate)} – ${niceDate(intent.returnDate || intent.departDate)} · ${checkedAgo(hotels.data.fetchedAt)}` : undefined}
              right={
                hotelList.length > 1 ? (
                  <Segmented value={hotelSort} onChange={setHotelSort} options={[{ id: 'recommended', label: 'Recommended' }, { id: 'cheapest', label: 'Cheapest' }, { id: 'rating', label: 'Top rated' }]} />
                ) : undefined
              }
            />
            {hotels.loading ? (
              <Skeletons kind="hotel" />
            ) : hotels.data?.status === 'ok' ? (
              <>
                {hotels.data.note && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{hotels.data.note}</p>}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {(allHotels ? sortedHotels : sortedHotels.slice(0, 6)).map((h) => (
                    <HotelCard key={h.id} hotel={h} badges={hotelPicks.badges.get(h.id) || []} nights={intent.nights} onBook={bookHotel} />
                  ))}
                </div>
                {!allHotels && sortedHotels.length > 6 && <MoreButton onClick={() => setAllHotels(true)} label={`Show ${sortedHotels.length - 6} more stays`} />}
              </>
            ) : (
              <LiveEmpty kind="hotels" status={hotels.data?.status} message={hotels.data?.message} onExpert={askExpert} onRetry={() => runLive(intent, plan.activityId)} actions={[]} />
            )}
          </section>

          {/* Packages */}
          <section id="packages" className="mt-10 scroll-mt-36">
            <SectionHead
              icon={<Package className="h-5 w-5" />}
              title={intent.packageDestinations.length ? `Travelzada packages for ${intent.packageDestinations.join(' & ')}` : 'Trips our travellers love'}
              note="Hotel, transfers and sightseeing in one price — planned by our team"
            />
            {plan.packages.length ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {plan.packages.map((p, i) => (
                  <MatchCard key={p.id} pkg={p} rank={i} adults={intent.adults} onLead={bookPackage} />
                ))}
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-600">No ready packages for this one — our experts can build it for you.</p>
            )}
          </section>

          {/* Expert */}
          <div className="mt-12 flex flex-col items-center gap-3 rounded-3xl border border-gray-200 bg-white p-6 text-center sm:flex-row sm:text-left">
            <div className="flex-1">
              <p className="font-semibold text-gray-900">Want someone to put it all together?</p>
              <p className="text-sm text-gray-600">A Travelzada expert checks these prices, holds the best ones and sends you one plan on WhatsApp — free.</p>
            </div>
            <button type="button" onClick={askExpert} className="inline-flex items-center gap-2 rounded-2xl bg-[#25D366] px-5 py-3 font-semibold text-white shadow hover:bg-[#1fb857]">
              <MessageCircle className="h-5 w-5" /> Talk to an expert
            </button>
          </div>
          <p className="mt-4 text-center text-xs text-gray-400">
            Prices are live from airlines and hotels when checked and can change. Flight prices are per adult incl. taxes; your expert confirms the final price before you pay.
          </p>
        </div>
      )}

      <LeadSheet
        open={!!lead}
        onClose={() => setLead(null)}
        source="AI Search"
        heading={lead?.heading}
        subtitle={lead?.subtitle}
        pkg={lead?.pkg || null}
        selection={lead?.selection || null}
        prefs={leadPrefs}
        query={prompt}
        activityId={plan?.activityId || null}
        shownMatches={plan?.packages.map((p) => ({ id: p.id, name: p.name, score: p.score }))}
        defaultTravelDate={intent?.departDate}
      />
    </div>
  )
}

/* ───────────── small pieces ───────────── */

function shiftDates(intent: TripIntent, days: number): Partial<TripIntent> {
  const add = (d: string) => new Date(Date.parse(d + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10)
  return { departDate: add(intent.departDate), returnDate: intent.returnDate ? add(intent.returnDate) : null, datesAssumed: false }
}

function SectionHead({ icon, title, note, right }: { icon: React.ReactNode; title: string; note?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900">
          <span className="text-bordeaux-600">{icon}</span> {title}
        </h2>
        {note && <p className="mt-0.5 text-xs text-gray-500">{note}</p>}
      </div>
      {right}
    </div>
  )
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: Array<{ id: T; label: string }> }) {
  return (
    <div className="inline-flex rounded-xl border border-gray-200 bg-white p-0.5">
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${value === o.id ? 'bg-bordeaux-600 text-white' : 'text-gray-600 hover:text-gray-900'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

function MoreButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className="mt-3 w-full rounded-2xl border border-gray-200 bg-white py-3 text-sm font-semibold text-gray-700 hover:border-bordeaux-300">
      {label}
    </button>
  )
}

function Skeletons({ kind }: { kind: 'flight' | 'hotel' }) {
  if (kind === 'flight')
    return (
      <div className="space-y-3" aria-label="Loading flights">
        {[0, 1, 2].map((i) => (
          <div key={i} className="animate-pulse rounded-2xl border border-gray-200 bg-white p-5">
            <div className="h-4 w-40 rounded bg-gray-200" />
            <div className="mt-4 flex items-center gap-3">
              <div className="h-7 w-14 rounded bg-gray-200" />
              <div className="h-px flex-1 bg-gray-200" />
              <div className="h-7 w-14 rounded bg-gray-200" />
            </div>
            <div className="mt-4 h-5 w-32 rounded bg-gray-200" />
          </div>
        ))}
        <p className="text-center text-xs text-gray-500">Checking live fares with the airlines…</p>
      </div>
    )
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading hotels">
      {[0, 1, 2].map((i) => (
        <div key={i} className="animate-pulse overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="aspect-[16/10] bg-gray-200" />
          <div className="space-y-2 p-4">
            <div className="h-4 w-3/4 rounded bg-gray-200" />
            <div className="h-3 w-1/2 rounded bg-gray-200" />
            <div className="h-5 w-1/3 rounded bg-gray-200" />
          </div>
        </div>
      ))}
    </div>
  )
}

function LiveEmpty({
  kind,
  status,
  message,
  onExpert,
  onRetry,
  actions,
}: {
  kind: 'flights' | 'hotels'
  status?: string
  message?: string
  onExpert: () => void
  onRetry: () => void
  actions: Array<{ label: string; onClick: () => void }>
}) {
  const copy: Record<string, string> = {
    need_origin: 'Pick your departure city above to see flights.',
    need_destination: `Tell us where you want to go to see ${kind}.`,
    not_configured: `Live ${kind} prices are being switched on. Our expert will send you today’s best ${kind === 'flights' ? 'fares' : 'stays'} on WhatsApp.`,
    no_results: kind === 'flights' ? 'No flights found for these dates.' : 'No stays found for these dates.',
    error: message || `We couldn’t load live ${kind} right now.`,
  }
  return (
    <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center">
      <p className="text-sm text-gray-700">{copy[status || 'error'] || copy.error}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {actions.map((a) => (
          <button key={a.label} type="button" onClick={a.onClick} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:border-bordeaux-300">
            {a.label}
          </button>
        ))}
        {status === 'error' && (
          <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:border-bordeaux-300">
            <RotateCcw className="h-4 w-4" /> Try again
          </button>
        )}
        {status !== 'need_origin' && status !== 'need_destination' && (
          <button type="button" onClick={onExpert} className="inline-flex items-center gap-1.5 rounded-xl bg-bordeaux-600 px-4 py-2 text-sm font-semibold text-white hover:bg-bordeaux-700">
            <MessageCircle className="h-4 w-4" /> Ask an expert
          </button>
        )}
      </div>
    </div>
  )
}
