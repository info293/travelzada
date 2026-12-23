'use client'

/**
 * AI Search — "trip matchmaker". One prompt → ONE perfect-match package shown in full, priced with a live flight.
 *
 * Flow: hero (prompt + wish chips) → quest loader (steps light up as the real work finishes) → reveal (confetti,
 * match ring, wish scoreboard) → the package in full + "Your trip total" (switch flights, budget meter, Book).
 * "Show me another match" swaps in the next package — still one at a time. When we don't sell the destination,
 * the page builds a live flight + hotel trip instead.
 *
 * APIs: POST /api/ai-search/plan (AI reads the prompt, matches + loads packages in full), then
 *       /api/ai-search/flights + /api/ai-search/hotels in parallel (live prices). Every Book → WhatsApp lead.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, ArrowRight, BedDouble, ChevronDown, Dices, Loader2, MessageCircle, Search, ShieldCheck, Sparkles, X, Zap } from 'lucide-react'
import type { FlightOption, FlightSearchResult, HotelOption, HotelSearchResult, MatchFacts, PackageDetail, TripIntent } from '@/lib/travelSearch/types'
import { HONEYPOT_FIELD } from '@/lib/spamGuard'
import LeadSheet, { type LeadPackage } from '@/components/tailored-travel/smart/LeadSheet'
import { getPlannerSessionId, type PlannerMatch } from '@/components/tailored-travel/smart/shared'
import FlightCard, { type FlightBadge } from './FlightCard'
import HotelCard, { type HotelBadge } from './HotelCard'
import PackageShowcase from './PackageShowcase'
import QuestLoader from './QuestLoader'
import TripBar from './TripBar'
import TripTotal, { MobileBookBar, tripTotals, type FlightPick } from './TripTotal'
import { MatchRing, WishChips, buildChecks, type WishCheck } from './WishChecks'
import { checkedAgo, hhmm, inr, niceDate, travellersText } from './format'

const EXAMPLES = [
  'Delhi to Bali in March, 5 nights, private pool villa, under ₹1.5 lakh for two',
  'Mumbai to Phuket for our anniversary, 6 nights in February, 4-star beach resort',
  'Bangalore to Kashmir in January for snow, honeymoon, 5 nights',
  'Family trip from Chennai to Singapore in May, 2 kids, 5 nights',
]
const WISHES = [
  { icon: '🏝️', label: 'Beach', add: 'beach stay' },
  { icon: '❄️', label: 'Snow', add: 'snow' },
  { icon: '💑', label: 'Honeymoon', add: 'honeymoon' },
  { icon: '🥂', label: 'Anniversary', add: 'anniversary' },
  { icon: '🏊', label: 'Private pool', add: 'private pool villa' },
  { icon: '👨‍👩‍👧', label: 'Family', add: 'family trip with kids' },
  { icon: '✈️', label: 'Direct flights', add: 'direct flights only' },
  { icon: '💰', label: 'Under ₹1 lakh', add: 'under ₹1 lakh for two' },
]
const FLOATERS = [
  { e: '✈️', x: '8%', y: '18%', d: 0 },
  { e: '🏝️', x: '88%', y: '22%', d: 0.6 },
  { e: '🏔️', x: '6%', y: '72%', d: 1.2 },
  { e: '🌴', x: '92%', y: '70%', d: 0.3 },
  { e: '🗺️', x: '78%', y: '88%', d: 0.9 },
  { e: '🧳', x: '18%', y: '90%', d: 1.5 },
]
const BRAND_CONFETTI = ['#651926', '#C9A0AC', '#E2DDE3', '#D4AF37']
const HERO_BG = {
  background:
    'radial-gradient(1100px 560px at 85% -10%, rgba(133,34,51,0.95), transparent 60%), radial-gradient(800px 480px at -10% 110%, rgba(212,175,55,0.16), transparent 60%), linear-gradient(160deg, #2A0910 0%, #1a0509 100%)',
}

interface PlanResponse {
  intent: TripIntent
  packages: PlannerMatch[]
  details: Record<string, PackageDetail>
  facts: Record<string, MatchFacts>
  catalogSize: number
  understood: string
  activityId: string | null
  liveMode: 'live' | 'sample' | 'off'
}
type Live<T> = { loading: boolean; data: T | null }
type Phase = 'idle' | 'searching' | 'revealed'
interface LeadState {
  heading: string
  subtitle?: string
  pkg?: LeadPackage | null
  selection: Record<string, unknown>
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const errorFlights = (message: string): FlightSearchResult => ({ status: 'error', flights: [], tripType: 'round', fetchedAt: new Date().toISOString(), message })
const errorHotels = (message: string): HotelSearchResult => ({ status: 'error', hotels: [], fetchedAt: new Date().toISOString(), message })

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error || 'Something went wrong. Please try again.')
  return data as T
}

async function fireConfetti(small = false) {
  try {
    const confetti = (await import('canvas-confetti')).default
    const base = { colors: BRAND_CONFETTI, zIndex: 150, disableForReducedMotion: true, ticks: 220 }
    confetti({ ...base, particleCount: small ? 40 : 100, spread: small ? 55 : 80, startVelocity: 42, origin: { x: 0.5, y: 0.35 } })
    if (!small)
      setTimeout(() => {
        confetti({ ...base, particleCount: 50, angle: 60, spread: 60, origin: { x: 0, y: 0.6 } })
        confetti({ ...base, particleCount: 50, angle: 120, spread: 60, origin: { x: 1, y: 0.6 } })
      }, 250)
  } catch {
    /* decoration only */
  }
}

/** Placeholder that types out the example prompts */
function useTypewriter(lines: string[], active: boolean) {
  const [text, setText] = useState('')
  useEffect(() => {
    if (!active) return
    let line = 0
    let i = 0
    let back = false
    let t: ReturnType<typeof setTimeout>
    const step = () => {
      const full = lines[line]
      if (!back) {
        i++
        setText(full.slice(0, i))
        if (i >= full.length) {
          back = true
          t = setTimeout(step, 1800)
          return
        }
      } else {
        i -= 3
        setText(full.slice(0, Math.max(0, i)))
        if (i <= 0) {
          back = false
          line = (line + 1) % lines.length
        }
      }
      t = setTimeout(step, back ? 18 : 38)
    }
    t = setTimeout(step, 400)
    return () => clearTimeout(t)
  }, [lines, active])
  return text
}

export default function AiSearch() {
  const reduce = useReducedMotion()
  const [prompt, setPrompt] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [step, setStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [plan, setPlan] = useState<PlanResponse | null>(null)
  const [flights, setFlights] = useState<Live<FlightSearchResult>>({ loading: false, data: null })
  const [hotels, setHotels] = useState<Live<HotelSearchResult>>({ loading: false, data: null })
  const [pickIdx, setPickIdx] = useState(0)
  const [mode, setMode] = useState<'package' | 'custom'>('package')
  const [flightId, setFlightId] = useState<string | null>(null)
  const [hotelId, setHotelId] = useState<string | null>(null)
  const [allFlightsOpen, setAllFlightsOpen] = useState(false)
  const [hotelsOpen, setHotelsOpen] = useState(false)
  const [lead, setLead] = useState<LeadState | null>(null)
  const [shared, setShared] = useState(false)
  const runId = useRef(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const matchRef = useRef<HTMLDivElement>(null)
  const typed = useTypewriter(EXAMPLES, phase === 'idle' && !prompt)

  /* ───────────── searching ───────────── */

  const runLive = useCallback((intent: TripIntent, activityId: string | null) => {
    const id = ++runId.current
    setFlights({ loading: true, data: null })
    setHotels({ loading: true, data: null })
    setFlightId(null)
    setHotelId(null)
    const f = postJson<FlightSearchResult>('/api/ai-search/flights', { intent, activityId })
      .then((d) => id === runId.current && setFlights({ loading: false, data: d }))
      .catch((e) => id === runId.current && setFlights({ loading: false, data: errorFlights(e.message) }))
    postJson<HotelSearchResult>('/api/ai-search/hotels', { intent, activityId })
      .then((d) => id === runId.current && setHotels({ loading: false, data: d }))
      .catch((e) => id === runId.current && setHotels({ loading: false, data: errorHotels(e.message) }))
    return f
  }, [])

  const search = useCallback(
    async (text: string) => {
      const q = text.replace(/\s+/g, ' ').trim()
      if (q.length < 3 || phase === 'searching') return
      setPrompt(q)
      setError(null)
      setStep(0)
      setPhase('searching')
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
      const slow = setTimeout(() => setStep((s) => Math.max(s, 1)), 2600)
      try {
        const data = await postJson<PlanResponse>('/api/ai-search/plan', { prompt: q, sessionId: getPlannerSessionId(), honeypot })
        clearTimeout(slow)
        setStep(2)
        setPlan(data)
        setPickIdx(0)
        setMode(data.intent.packageDestinations.length || !data.intent.destination ? 'package' : 'custom')
        setHotelsOpen(false)
        const f = runLive(data.intent, data.activityId)
        await Promise.race([f, sleep(2600)])
        setStep(3)
        await sleep(reduce ? 0 : 700)
        setPhase('revealed')
        fireConfetti()
        try {
          const url = new URL(window.location.href)
          url.searchParams.set('q', q)
          window.history.replaceState(null, '', url.toString())
        } catch {}
      } catch (e) {
        clearTimeout(slow)
        setError((e as Error).message)
        setPhase(plan ? 'revealed' : 'idle')
      }
    },
    [phase, honeypot, runLive, reduce, plan],
  )

  /** Trip bar edits: live prices again + re-match packages (no AI) */
  const refine = useCallback(
    async (patch: Partial<TripIntent>) => {
      if (!plan) return
      const intent = { ...plan.intent, ...patch }
      const viewing = plan.packages[pickIdx % Math.max(1, plan.packages.length)]?.id
      setPlan({ ...plan, intent })
      runLive(intent, plan.activityId)
      try {
        const data = await postJson<PlanResponse>('/api/ai-search/plan', { intent, sessionId: getPlannerSessionId() })
        setPlan((p) => (p ? { ...p, packages: data.packages, details: data.details, facts: data.facts, understood: data.understood, intent: data.intent } : p))
        // Stay on the package they were looking at if it still matches
        const keep = data.packages.findIndex((x) => x.id === viewing)
        setPickIdx(keep >= 0 ? keep : 0)
      } catch {
        /* keep the old match */
      }
    },
    [plan, runLive, pickIdx],
  )

  // Shared link (?q=…) → search once (React dev mode runs effects twice)
  const autoStarted = useRef(false)
  useEffect(() => {
    if (autoStarted.current) return
    autoStarted.current = true
    const q = new URLSearchParams(window.location.search).get('q')
    if (q) search(q)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleWish = (add: string) => {
    setPrompt((p) => {
      if (p.toLowerCase().includes(add.toLowerCase())) return p.replace(new RegExp(`,?\\s*${add.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), '').trim()
      return p.trim() ? `${p.trim().replace(/[,.]$/, '')}, ${add}` : add
    })
    inputRef.current?.focus()
  }

  /* ───────────── derived ───────────── */

  const intent = plan?.intent || null
  const flightList = useMemo(() => flights.data?.flights || [], [flights.data])
  const hotelList = useMemo(() => hotels.data?.hotels || [], [hotels.data])

  const picks = useMemo(() => {
    const out: Partial<Record<FlightPick, FlightOption>> = {}
    if (!flightList.length) return out
    out.best = flightList.find((f) => f.best) || flightList[0]
    out.cheapest = [...flightList].sort((a, b) => a.price - b.price)[0]
    out.fastest = [...flightList].sort((a, b) => a.durationMin - b.durationMin)[0]
    return out
  }, [flightList])
  const flightBadges = useMemo(() => {
    const m = new Map<string, FlightBadge[]>()
    ;(Object.keys(picks) as FlightPick[]).forEach((k) => picks[k] && m.set(picks[k]!.id, [...(m.get(picks[k]!.id) || []), k]))
    return m
  }, [picks])
  const flight = flightList.find((f) => f.id === flightId) || picks.best || null

  const hotelPicks = useMemo(() => {
    const badges = new Map<string, HotelBadge[]>()
    if (!hotelList.length) return { badges, value: null as HotelOption | null }
    const add = (id: string, b: HotelBadge) => badges.set(id, [...(badges.get(id) || []), b])
    const trusted = hotelList.filter((h) => (h.rating || 0) >= 4.2 && (h.reviews || 0) >= 25)
    const good = trusted.length ? trusted : hotelList.filter((h) => (h.rating || 0) >= 4.2)
    const value = (good.length ? good : hotelList).reduce((a, b) => (b.pricePerNight < a.pricePerNight ? b : a))
    const rated = [...hotelList].filter((h) => (h.reviews || 0) >= 30).sort((a, b) => (b.rating || 0) - (a.rating || 0))[0]
    const cheapest = hotelList.reduce((a, b) => (b.pricePerNight < a.pricePerNight ? b : a))
    add(value.id, 'value')
    if (rated && rated.id !== value.id) add(rated.id, 'rated')
    if (cheapest.id !== value.id) add(cheapest.id, 'cheapest')
    return { badges, value }
  }, [hotelList])
  const hotel = hotelList.find((h) => h.id === hotelId) || hotelPicks.value

  const packages = plan?.packages || []
  const current = packages.length ? packages[pickIdx % packages.length] : null
  const pkg = current ? plan?.details[current.id] || null : null
  const facts = current ? plan?.facts[current.id] || null : null
  const showPackage = mode === 'package' && !!pkg
  const totals = intent ? tripTotals(intent, showPackage ? pkg : null, showPackage ? null : hotel, flight) : null

  const checks: WishCheck[] = useMemo(() => {
    if (!intent) return []
    if (showPackage && pkg) return buildChecks({ intent, pkg, facts, total: totals?.total || null, flight })
    // Custom trip (no package for this place): score the live flight + hotel
    const out: WishCheck[] = []
    if (intent.destination) out.push({ key: 'dest', icon: '📍', label: intent.destination.name, state: 'yes', hint: 'Live flights and hotels for your trip' })
    out.push({ key: 'nights', icon: '🌙', label: `${intent.nights} nights`, state: 'yes', hint: 'Just the length you wanted' })
    if (intent.hotelStars.length && hotel?.stars) out.push({ key: 'stars', icon: '🏨', label: `${hotel.stars}★ stay`, state: intent.hotelStars.includes(hotel.stars) || hotel.stars > Math.max(...intent.hotelStars) ? 'yes' : 'near', hint: 'Your picked hotel' })
    if (intent.budgetTotal && totals?.total) {
      const gap = intent.budgetTotal - totals.total
      out.push({ key: 'budget', icon: '💰', label: `Under ${inr(intent.budgetTotal)}`, state: gap >= 0 ? 'yes' : -gap <= intent.budgetTotal * 0.1 ? 'near' : 'no', hint: gap >= 0 ? `${inr(gap)} under budget` : `${inr(-gap)} over budget` })
    }
    if (intent.nonstop && flight) out.push({ key: 'nonstop', icon: '✈️', label: 'Non-stop', state: flight.stops === 0 ? 'yes' : 'near', hint: flight.stops === 0 ? 'Direct flight picked' : 'No direct flight on this date' })
    return out
  }, [intent, showPackage, pkg, facts, totals?.total, flight, hotel])
  const yes = checks.filter((c) => c.state === 'yes').length
  const matchPct = showPackage && current ? current.score : checks.length ? Math.round((checks.reduce((s, c) => s + (c.state === 'yes' ? 1 : c.state === 'near' ? 0.5 : 0), 0) / checks.length) * 100) : 0

  const nextMatch = () => {
    if (packages.length < 2) return
    setPickIdx((i) => (i + 1) % packages.length)
    setMode('package')
    fireConfetti(true)
    matchRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }

  /* ───────────── leads ───────────── */

  const tripLine = intent
    ? `${intent.origin ? intent.origin.city + ' → ' : ''}${intent.destination?.name || pkg?.destination || 'trip'}, ${niceDate(intent.departDate)}${intent.returnDate ? ` – ${niceDate(intent.returnDate)}` : ''}, ${travellersText(intent.adults, intent.children)}`
    : ''
  const flightLine = (f: FlightOption) => `${f.airlines.join(' + ')} ${f.depart.id}→${f.arrive.id} ${niceDate(f.depart.time)} ${hhmm(f.depart.time)} (${f.stops ? `${f.stops} stop` : 'non-stop'}, ${inr(f.price)} per adult)`
  const flightData = (f: FlightOption) => ({ airlines: f.airlines, flightNumbers: f.segments.map((s) => s.flightNumber), from: f.depart, to: f.arrive, stops: f.stops, durationMin: f.durationMin, pricePerAdult: f.price })
  const hotelData = (h: HotelOption) => ({ name: h.name, stars: h.stars, rating: h.rating, pricePerNight: h.pricePerNight, totalPrice: h.totalPrice, freeCancellation: h.freeCancellation, propertyToken: h.id })
  const tripData = () =>
    intent ? { origin: intent.origin, destination: intent.destination, departDate: intent.departDate, returnDate: intent.returnDate, nights: intent.nights, adults: intent.adults, children: intent.children, estimatedTotal: totals?.total || null, sample: !!(flights.data?.sample || hotels.data?.sample) } : {}

  const bookTrip = () => {
    if (showPackage && pkg && current) {
      setLead({
        heading: 'Book this trip with an expert',
        subtitle: `${pkg.name}${flight ? ` + ${flight.airlines.join(' + ')} flight` : ''} · ≈ ${inr(totals?.total || 0)}`,
        pkg: { id: pkg.id, name: pkg.name, destination: pkg.destination, nights: pkg.nights, pricePerPerson: pkg.pricePerPerson },
        selection: { kind: 'package', summary: [pkg.name, flight ? flightLine(flight) : '', tripLine, totals?.total ? `≈ ${inr(totals.total)} total` : ''].filter(Boolean).join(' + '), packageId: pkg.id, packageCode: pkg.code, matchScore: current.score, flight: flight ? flightData(flight) : null, trip: tripData() },
      })
    } else {
      setLead({
        heading: 'Book this trip with an expert',
        subtitle: [flight ? flightLine(flight) : '', hotel ? hotel.name : ''].filter(Boolean).join(' + '),
        selection: { kind: 'trip', summary: [flight ? flightLine(flight) : '', hotel ? `${hotel.name}, ${intent?.nights} nights` : '', tripLine].filter(Boolean).join(' + '), flight: flight ? flightData(flight) : null, hotel: hotel ? hotelData(hotel) : null, trip: tripData() },
      })
    }
  }
  const bookHotel = (h: HotelOption) =>
    setLead({ heading: 'Book this hotel with an expert', subtitle: `${h.name} (${inr(h.pricePerNight)}/night)`, selection: { kind: 'hotel', summary: `${h.name}, ${intent?.nights} nights — ${tripLine}`, hotel: hotelData(h), trip: tripData() } })
  const askExpert = () =>
    setLead({ heading: 'Ask our trip expert', subtitle: 'Tell us how to reach you — we reply on WhatsApp, usually within minutes.', selection: { kind: 'question', summary: `${showPackage && pkg ? pkg.name + ' — ' : ''}${tripLine || prompt}`, packageId: showPackage ? pkg?.id : undefined, trip: tripData() } })
  const share = async () => {
    try {
      const url = window.location.href
      if (navigator.share) await navigator.share({ title: 'My Travelzada trip match', url })
      else await navigator.clipboard.writeText(url)
      setShared(true)
      setTimeout(() => setShared(false), 2500)
    } catch {}
  }
  const leadPrefs = intent ? { destinations: [pkg?.destination || intent.destination?.name].filter(Boolean) as string[], nights: intent.nights, adults: intent.adults, occasion: intent.occasion } : null

  const sample = !!(flights.data?.sample || hotels.data?.sample)

  /* ───────────── render ───────────── */

  const tripTotal = intent && (
    <TripTotal
      intent={intent}
      pkg={showPackage ? pkg : null}
      hotel={showPackage ? null : hotel}
      flights={flights}
      flight={flight}
      picks={picks}
      onPickFlight={(f) => setFlightId(f.id)}
      onShowAllFlights={() => setAllFlightsOpen(true)}
      onOrigin={(origin) => refine({ origin, originAssumed: false })}
      onBook={bookTrip}
      onAsk={askExpert}
      onShare={share}
      shared={shared}
      onMatchNights={(n) => {
        const ret = new Date(Date.parse(intent.departDate + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)
        refine({ nights: n, returnDate: ret, datesAssumed: false })
      }}
    />
  )

  return (
    <div className="w-full">
      {/* ═════ Hero / quest ═════ */}
      {phase !== 'revealed' && (
        <section className="relative isolate overflow-hidden text-white" style={HERO_BG}>
          {!reduce &&
            FLOATERS.map((f) => (
              <motion.span
                key={f.e}
                className="pointer-events-none absolute hidden select-none text-4xl opacity-40 md:block"
                style={{ left: f.x, top: f.y }}
                animate={{ y: [0, -14, 0], rotate: [0, 6, 0] }}
                transition={{ duration: 5 + f.d, repeat: Infinity, ease: 'easeInOut', delay: f.d }}
                aria-hidden="true"
              >
                {f.e}
              </motion.span>
            ))}
          <div className="relative mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl flex-col justify-center px-4 py-12 sm:px-6 md:min-h-[calc(100vh-6rem)]">
            <motion.div initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-[#D4AF37]">
                <Sparkles className="h-3.5 w-3.5" /> AI trip matchmaker
              </span>
              <h1 className="mt-5 font-display text-5xl font-bold leading-[1.05] sm:text-7xl">
                Where to, <span className="italic text-[#D4AF37]">dreamer?</span>
              </h1>
              {phase === 'idle' && <p className="mx-auto mt-4 max-w-xl text-base text-white/80 sm:text-lg">Describe your dream trip like you’d tell a friend. Our AI finds your one perfect match — priced with live flights.</p>}
            </motion.div>

            {phase === 'searching' ? (
              <div className="mt-10">
                <QuestLoader step={step} catalogSize={plan?.catalogSize} prompt={prompt} />
              </div>
            ) : (
              <motion.div initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    search(prompt)
                  }}
                  className="relative mt-8 rounded-[28px] bg-white p-2 shadow-2xl shadow-black/40 ring-1 ring-[#D4AF37]/30 focus-within:ring-4 focus-within:ring-[#D4AF37]/40"
                >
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
                    rows={3}
                    maxLength={500}
                    placeholder={typed || 'Describe your trip…'}
                    className="w-full resize-none rounded-3xl bg-transparent px-4 pb-2 pt-3 text-base text-gray-900 placeholder-gray-400 outline-none sm:text-lg"
                    aria-label="Describe your trip"
                  />
                  <div className="flex items-center justify-between gap-2 px-2 pb-1">
                    <span className="hidden text-xs text-gray-400 sm:inline">From where · where to · when · who · budget</span>
                    <motion.button
                      type="submit"
                      disabled={prompt.trim().length < 3}
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                      className="ml-auto inline-flex h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-bordeaux-600 to-bordeaux-800 px-6 font-bold text-white shadow-lg disabled:opacity-40"
                    >
                      Find my match <Sparkles className="h-4 w-4 text-[#D4AF37]" />
                    </motion.button>
                  </div>
                  <input type="text" name={HONEYPOT_FIELD} value={honeypot} onChange={(e) => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-px w-px opacity-0" />
                </form>
                {error && (
                  <p className="mt-3 flex items-center justify-center gap-1.5 text-sm text-amber-200">
                    <AlertCircle className="h-4 w-4" /> {error}
                  </p>
                )}

                <p className="mt-6 text-center text-xs font-bold uppercase tracking-widest text-white/50">Tap to add a wish</p>
                <div className="mt-2.5 flex flex-wrap justify-center gap-2">
                  {WISHES.map((w, i) => {
                    const on = prompt.toLowerCase().includes(w.add.toLowerCase())
                    return (
                      <motion.button
                        key={w.label}
                        type="button"
                        onClick={() => toggleWish(w.add)}
                        initial={reduce ? false : { opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.2 + i * 0.05 }}
                        whileTap={{ scale: 0.9 }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors ${on ? 'border-[#D4AF37] bg-[#D4AF37] text-[#2A0910]' : 'border-white/20 bg-white/10 text-white hover:bg-white/20'}`}
                        aria-pressed={on}
                      >
                        <span aria-hidden="true">{w.icon}</span> {w.label}
                      </motion.button>
                    )
                  })}
                </div>

                <p className="mt-8 text-center text-xs font-bold uppercase tracking-widest text-white/50">Or try one of these</p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {EXAMPLES.map((ex) => (
                    <button key={ex} type="button" onClick={() => search(ex)} className="group flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 text-left text-sm text-white/90 transition-colors hover:border-[#D4AF37]/50 hover:bg-white/10">
                      <span>{ex}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#D4AF37] transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>

                <ul className="mt-10 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-white/70">
                  <li className="flex items-center gap-1.5"><Zap className="h-4 w-4 text-[#D4AF37]" /> Live flight prices</li>
                  <li className="flex items-center gap-1.5"><Sparkles className="h-4 w-4 text-[#D4AF37]" /> One perfect match, not 100 tabs</li>
                  <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-[#D4AF37]" /> A real expert books it</li>
                </ul>
              </motion.div>
            )}
          </div>
        </section>
      )}

      {/* ═════ The reveal ═════ */}
      {phase === 'revealed' && plan && intent && (
        <>
          <section ref={matchRef} className="relative isolate scroll-mt-20 overflow-hidden text-white" style={HERO_BG}>
            <div className="relative mx-auto max-w-6xl px-4 pb-24 pt-5 sm:px-6">
              {/* Search again */}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  search(prompt)
                }}
                className="flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 p-1.5 backdrop-blur"
              >
                <Search className="ml-2 h-4 w-4 shrink-0 text-white/60" />
                <input value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={500} className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white placeholder-white/50 outline-none" aria-label="Search again" placeholder="Describe another trip…" />
                <button type="submit" disabled={prompt.trim().length < 3} className="shrink-0 rounded-xl bg-[#D4AF37] px-4 py-2 text-sm font-bold text-[#2A0910] disabled:opacity-50">
                  Search again
                </button>
              </form>
              {error && <p className="mt-2 text-sm text-amber-200">{error}</p>}

              <AnimatePresence mode="wait">
                <motion.div
                  key={showPackage ? `p-${current?.id}` : 'custom'}
                  initial={reduce ? false : { opacity: 0, y: 24, rotateX: -8 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -16 }}
                  transition={{ duration: 0.45 }}
                  className="mt-7 flex flex-col gap-5 sm:flex-row sm:items-center"
                >
                  <MatchRing pct={matchPct} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-widest text-[#D4AF37]">
                      {showPackage ? (pickIdx === 0 ? '🎯 Your perfect match' : `🎲 Match ${pickIdx + 1} of ${packages.length}`) : intent.unsupportedDestination ? `✈️ Your live trip to ${intent.unsupportedDestination}` : '✈️ Your live trip'}
                    </p>
                    <h1 className="mt-1 font-display text-3xl font-bold leading-tight sm:text-5xl">{showPackage && pkg ? pkg.name : `${intent.origin ? intent.origin.city + ' → ' : ''}${intent.destination?.name || 'Your trip'}`}</h1>
                    <p className="mt-1.5 text-sm text-white/75">
                      {showPackage && pkg ? `${pkg.destination} · ${pkg.nights}N / ${pkg.days}D · from ${inr(pkg.pricePerPerson)} per person` : `${niceDate(intent.departDate)}${intent.returnDate ? ` – ${niceDate(intent.returnDate)}` : ''} · live flights & hotels`}
                      {checks.length > 0 && <span className="ml-2 rounded-full bg-white/15 px-2 py-0.5 font-semibold text-white">{yes} of {checks.length} wishes ✓</span>}
                    </p>
                  </div>
                </motion.div>
              </AnimatePresence>

              {checks.length > 0 && (
                <div className="mt-5" key={`chips-${current?.id}-${mode}`}>
                  <WishChips checks={checks} />
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-2">
                {showPackage && packages.length > 1 && (
                  <motion.button type="button" onClick={nextMatch} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.95 }} className="inline-flex items-center gap-2 rounded-2xl border border-[#D4AF37]/60 bg-[#D4AF37]/10 px-4 py-2.5 text-sm font-bold text-[#D4AF37] hover:bg-[#D4AF37]/20">
                    <Dices className="h-4 w-4" /> Not quite? Show me another match
                  </motion.button>
                )}
                {!showPackage && packages.length > 0 && plan.details[packages[0].id] && (
                  <button type="button" onClick={() => setMode('package')} className="inline-flex items-center gap-2 rounded-2xl border border-[#D4AF37]/60 bg-[#D4AF37]/10 px-4 py-2.5 text-sm font-bold text-[#D4AF37] hover:bg-[#D4AF37]/20">
                    <Sparkles className="h-4 w-4" /> Prefer a ready-made trip? See our closest package
                  </button>
                )}
                {showPackage && intent.unsupportedDestination && (
                  <button type="button" onClick={() => setMode('custom')} className="inline-flex items-center gap-2 rounded-2xl border border-white/25 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10">
                    ✈️ Back to my {intent.unsupportedDestination} trip
                  </button>
                )}
                {sample && <span className="inline-flex items-center rounded-full bg-amber-300 px-3 py-1 text-xs font-bold text-amber-950">Sample prices — test mode</span>}
              </div>
            </div>
          </section>

          <div className="relative z-10 mx-auto -mt-16 max-w-6xl px-4 pb-28 sm:px-6 lg:pb-16">
            {/* Trip bar */}
            <div className="rounded-3xl border border-gray-200 bg-white p-4 shadow-lg sm:p-5">
              <p className="mb-2.5 text-xs font-bold uppercase tracking-widest text-gray-400">Your trip · tap to change</p>
              <TripBar intent={intent} onChange={refine} busy={flights.loading || hotels.loading} />
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
              <div className="min-w-0 space-y-6">
                <div className="lg:hidden">{tripTotal}</div>

                {showPackage && pkg ? (
                  <AnimatePresence mode="wait">
                    <motion.div key={pkg.id} initial={reduce ? false : { opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -30 }} transition={{ duration: 0.35 }}>
                      <PackageShowcase pkg={pkg} travellers={totals?.travellers || 2} />
                    </motion.div>
                  </AnimatePresence>
                ) : (
                  <HotelsBlock hotels={hotels} intent={intent} list={hotelList} badges={hotelPicks.badges} selectedId={hotel?.id || null} onPick={(h) => setHotelId(h.id)} picker />
                )}

                {/* Own hotel instead (package mode) */}
                {showPackage && (hotels.loading || hotelList.length > 0) && (
                  <div className="rounded-3xl border border-gray-200 bg-white">
                    <button type="button" onClick={() => setHotelsOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 p-5 text-left" aria-expanded={hotelsOpen}>
                      <span>
                        <span className="flex items-center gap-2 font-semibold text-gray-900"><BedDouble className="h-5 w-5 text-bordeaux-600" /> Prefer to pick your own hotel?</span>
                        <span className="text-sm text-gray-500">Live prices for {hotelList.length || '…'} stays in {intent.destination?.hotelArea || intent.destination?.name || pkg?.destination}</span>
                      </span>
                      <ChevronDown className={`h-5 w-5 shrink-0 text-gray-400 transition-transform ${hotelsOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {hotelsOpen && (
                      <div className="border-t border-gray-100 p-5">
                        <HotelsBlock hotels={hotels} intent={intent} list={hotelList} badges={hotelPicks.badges} selectedId={null} onPick={bookHotel} />
                      </div>
                    )}
                  </div>
                )}

                {/* Next match */}
                {showPackage && packages.length > 1 && (
                  <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-bordeaux-200 bg-bordeaux-50/50 p-6 text-center">
                    <p className="font-display text-2xl font-bold text-gray-900">Not feeling this one?</p>
                    <p className="text-sm text-gray-600">We have {packages.length - 1} more {packages.length - 1 === 1 ? 'match' : 'matches'} for you. See them one by one.</p>
                    <motion.button type="button" onClick={nextMatch} whileHover={{ scale: 1.04, rotate: -1 }} whileTap={{ scale: 0.95 }} className="inline-flex items-center gap-2 rounded-2xl bg-bordeaux-700 px-5 py-3 font-bold text-white shadow-lg">
                      <Dices className="h-5 w-5" /> Show me another match
                    </motion.button>
                  </div>
                )}

                <p className="text-center text-xs text-gray-400">
                  Flight prices are live per adult incl. taxes{flights.data?.status === 'ok' ? ` (${checkedAgo(flights.data.fetchedAt)})` : ''} and can change. Your expert confirms the final price before you pay anything.
                </p>
              </div>

              <aside className="hidden lg:block">
                <div className="sticky top-28">{tripTotal}</div>
              </aside>
            </div>
          </div>

          {totals && <MobileBookBar total={totals.total} onBook={bookTrip} />}
        </>
      )}

      {/* All flights */}
      <AnimatePresence>
        {allFlightsOpen && intent && (
          <motion.div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAllFlightsOpen(false)}>
            <motion.div
              className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-gray-50 sm:rounded-3xl"
              initial={{ y: 40 }}
              animate={{ y: 0 }}
              exit={{ y: 40 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label="Choose your flight"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-5 py-4">
                <div>
                  <p className="font-bold text-gray-900">Choose your flight</p>
                  <p className="text-xs text-gray-500">{intent.origin?.city} → {intent.destination?.name} · {niceDate(intent.departDate)} · price per adult</p>
                </div>
                <button type="button" onClick={() => setAllFlightsOpen(false)} className="rounded-full p-2 hover:bg-gray-100" aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-3 p-4">
                {flightList.map((f) => (
                  <FlightCard
                    key={f.id}
                    flight={f}
                    badges={flightBadges.get(f.id) || []}
                    roundTrip={flights.data?.tripType !== 'oneway'}
                    travellers={totals?.travellers || 2}
                    actionLabel="Choose this flight"
                    selected={flight?.id === f.id}
                    onBook={(x) => {
                      setFlightId(x.id)
                      setAllFlightsOpen(false)
                    }}
                  />
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
        shownMatches={packages.map((p) => ({ id: p.id, name: p.name, score: p.score }))}
        defaultTravelDate={intent?.departDate}
      />
    </div>
  )
}

/* ───────────── live hotels ───────────── */

function HotelsBlock({
  hotels,
  intent,
  list,
  badges,
  selectedId,
  onPick,
  picker,
}: {
  hotels: Live<HotelSearchResult>
  intent: TripIntent
  list: HotelOption[]
  badges: Map<string, HotelBadge[]>
  selectedId: string | null
  onPick: (h: HotelOption) => void
  picker?: boolean
}) {
  const [all, setAll] = useState(false)
  if (hotels.loading)
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="animate-pulse overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <div className="aspect-[16/10] bg-gray-200" />
            <div className="space-y-2 p-4">
              <div className="h-4 w-3/4 rounded bg-gray-200" />
              <div className="h-3 w-1/2 rounded bg-gray-200" />
            </div>
          </div>
        ))}
        <p className="col-span-full flex items-center justify-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Finding stays…</p>
      </div>
    )
  if (hotels.data?.status !== 'ok')
    return (
      <div className="rounded-3xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-600">
        {hotels.data?.status === 'not_configured' || hotels.data?.status === 'error'
          ? 'Live hotel prices aren’t available right now — your expert will send the best stays on WhatsApp.'
          : hotels.data?.status === 'need_destination'
            ? 'Tell us where you’d like to go to see hotels.'
            : 'No stays found for these dates — try changing the dates above.'}
      </div>
    )
  return (
    <div>
      {picker && (
        <div className="mb-3">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-gray-900">🛏️ Pick your stay</h2>
          <p className="text-sm text-gray-500">{list.length} live options · {niceDate(intent.departDate)} – {niceDate(intent.returnDate || intent.departDate)} · tap Choose to add it to your trip</p>
        </div>
      )}
      {hotels.data.note && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{hotels.data.note}</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(all ? list : list.slice(0, 4)).map((h) => (
          <HotelCard key={h.id} hotel={h} badges={badges.get(h.id) || []} nights={intent.nights} onBook={onPick} actionLabel={picker ? 'Choose' : undefined} selected={picker && selectedId === h.id} />
        ))}
      </div>
      {!all && list.length > 4 && (
        <button type="button" onClick={() => setAll(true)} className="mt-3 w-full rounded-2xl border border-gray-200 bg-white py-3 text-sm font-semibold text-gray-700 hover:border-bordeaux-300">
          Show {list.length - 4} more stays
        </button>
      )}
      {!picker && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-500"><MessageCircle className="h-3.5 w-3.5" /> Tap Book and your expert swaps this hotel into your trip.</p>
      )}
    </div>
  )
}
