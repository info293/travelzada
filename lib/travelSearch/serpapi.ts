/**
 * Live flight and hotel prices (server-side), via SerpApi's Google Flights and Google Hotels APIs.
 *
 * Why SerpApi: Amadeus Self-Service closed in July 2026, and bookable APIs (Duffel, TBO, TripJack, LiteAPI…)
 * need contracts/verification. SerpApi returns what Google Flights / Google Hotels show right now — every
 * airline incl. IndiGo and Air India, every hotel — with a free plan (250 searches/month) and paid plans from
 * $25/month. We show prices and our trip expert books (lead), so search-only data is enough.
 *
 * Setup: SERPAPI_API_KEY in .env / Vercel. TRAVEL_SEARCH_MOCK=1 returns sample data for testing without a key.
 * Credits: flights are searched for ONE adult (per-person price, more cache hits); results are cached here for
 * 20 minutes, and SerpApi's own 1-hour cache for identical searches is free.
 *
 * Swapping provider later (e.g. TBO / TripJack net rates): keep searchFlights / searchHotels signatures.
 */
import { createHash } from 'crypto'
import type { FlightOption, FlightSearchResult, HotelOption, HotelSearchResult, TripIntent } from './types'
import { sampleFlights, sampleHotels } from './mock'

const ENDPOINT = 'https://serpapi.com/search.json'
const CACHE_MS = 20 * 60_000
const MAX_FLIGHTS = 15
const MAX_HOTELS = 15

export const liveSearchMode = (): 'live' | 'sample' | 'off' =>
  process.env.SERPAPI_API_KEY ? 'live' : process.env.TRAVEL_SEARCH_MOCK === '1' ? 'sample' : 'off'

/* ───────────────────────────── tiny in-memory cache ───────────────────────────── */

const cache = new Map<string, { at: number; value: unknown }>()
function cached<T>(key: string): T | null {
  const hit = cache.get(key)
  if (!hit) return null
  if (Date.now() - hit.at > CACHE_MS) {
    cache.delete(key)
    return null
  }
  return hit.value as T
}
function remember(key: string, value: unknown) {
  if (cache.size > 300) cache.delete(cache.keys().next().value as string)
  cache.set(key, { at: Date.now(), value })
}

class SerpApiError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

async function serp(params: Record<string, string | undefined>): Promise<any> {
  const url = new URL(ENDPOINT)
  for (const [k, v] of Object.entries({ ...params, api_key: process.env.SERPAPI_API_KEY })) if (v !== undefined && v !== '') url.searchParams.set(k, v)
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(35_000) })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new SerpApiError(String(data?.error || `SerpApi HTTP ${res.status}`), res.status)
  return data
}

const isNoResults = (msg: string) => /hasn'?t returned any results|no results|didn'?t return/i.test(msg)
const shortId = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 12)

/* ───────────────────────────── flights ───────────────────────────── */

const CLASS_CODE = { economy: '1', premium: '2', business: '3', first: '4' } as const

function toFlight(item: any, best: boolean): FlightOption | null {
  const segs: any[] = Array.isArray(item?.flights) ? item.flights : []
  const price = Number(item?.price)
  if (!segs.length || !Number.isFinite(price) || price <= 0) return null
  const first = segs[0]
  const last = segs[segs.length - 1]
  const airport = (a: any) => ({ id: String(a?.id || ''), name: String(a?.name || ''), time: String(a?.time || '') })
  const segments = segs.map((s) => ({
    airline: String(s?.airline || ''),
    flightNumber: String(s?.flight_number || ''),
    from: airport(s?.departure_airport),
    to: airport(s?.arrival_airport),
    durationMin: Number(s?.duration) || 0,
    airplane: s?.airplane ? String(s.airplane) : undefined,
    legroom: s?.legroom ? String(s.legroom) : undefined,
  }))
  const airlines = Array.from(new Set(segments.map((s) => s.airline).filter(Boolean)))
  return {
    id: shortId(segments.map((s) => `${s.flightNumber}@${s.from.time}`).join('|')),
    price: Math.round(price),
    airlines,
    airlineLogo: item?.airline_logo || first?.airline_logo || undefined,
    depart: airport(first?.departure_airport),
    arrive: airport(last?.arrival_airport),
    durationMin: Number(item?.total_duration) || segments.reduce((a, s) => a + s.durationMin, 0),
    stops: segs.length - 1,
    layovers: (Array.isArray(item?.layovers) ? item.layovers : []).map((l: any) => ({
      id: String(l?.id || ''),
      name: String(l?.name || ''),
      durationMin: Number(l?.duration) || 0,
      overnight: !!l?.overnight,
    })),
    segments,
    best,
    emissionsDiffPercent: Number.isFinite(Number(item?.carbon_emissions?.difference_percent)) ? Number(item.carbon_emissions.difference_percent) : undefined,
    extensions: Array.isArray(item?.extensions) ? item.extensions.slice(0, 4).map(String) : undefined,
  }
}

export async function searchFlights(intent: TripIntent): Promise<FlightSearchResult> {
  const tripType = intent.returnDate ? 'round' : 'oneway'
  const base = { tripType, fetchedAt: new Date().toISOString(), flights: [] as FlightOption[] } as const
  if (!intent.origin) return { ...base, status: 'need_origin' }
  if (!intent.destination?.iata) return { ...base, status: 'need_destination' }
  if (intent.origin.iata === intent.destination.iata) return { ...base, status: 'no_results', message: 'You are already there — no flight needed.' }

  const mode = liveSearchMode()
  if (mode === 'off') return { ...base, status: 'not_configured' }
  if (mode === 'sample') return sampleFlights(intent)

  const params = {
    engine: 'google_flights',
    departure_id: intent.origin.iata,
    arrival_id: intent.destination.iata,
    outbound_date: intent.departDate,
    return_date: intent.returnDate || undefined,
    type: intent.returnDate ? '1' : '2',
    adults: '1',
    travel_class: CLASS_CODE[intent.cabin] || '1',
    stops: intent.nonstop ? '1' : undefined,
    currency: 'INR',
    gl: 'in',
    hl: 'en',
  }
  const key = 'f:' + JSON.stringify(params)
  const hit = cached<FlightSearchResult>(key)
  if (hit) return hit

  try {
    const data = await serp(params)
    if (data?.error) {
      const msg = String(data.error)
      return { ...base, status: isNoResults(msg) ? 'no_results' : 'error', message: isNoResults(msg) ? undefined : msg }
    }
    const best = (data?.best_flights || []).map((f: any) => toFlight(f, true))
    const other = (data?.other_flights || []).map((f: any) => toFlight(f, false))
    const seen = new Set<string>()
    const flights = [...best, ...other].filter((f): f is FlightOption => !!f && !seen.has(f.id) && !!seen.add(f.id)).slice(0, MAX_FLIGHTS)
    const pi = data?.price_insights
    const range = Array.isArray(pi?.typical_price_range) && pi.typical_price_range.length >= 2 ? [Number(pi.typical_price_range[0]), Number(pi.typical_price_range[1])] : null
    const result: FlightSearchResult = {
      ...base,
      status: flights.length ? 'ok' : 'no_results',
      flights,
      insight: pi ? { lowest: Number(pi.lowest_price) || undefined, level: pi.price_level ? String(pi.price_level) : undefined, typicalRange: range as [number, number] | undefined } : null,
    }
    remember(key, result)
    return result
  } catch (err) {
    const msg = (err as Error).message
    console.error('[ai-search] flights failed:', msg)
    return { ...base, status: isNoResults(msg) ? 'no_results' : 'error', message: isNoResults(msg) ? undefined : 'Live flight prices are not available right now.' }
  }
}

/* ───────────────────────────── hotels ───────────────────────────── */

/** "beachfront private pool villas in Seminyak, Bali" */
export function hotelQuery(intent: TripIntent, plain = false): string {
  const area = intent.destination?.hotelArea || intent.destination?.name || ''
  const kind = intent.hotelType === 'villa' ? 'private pool villas' : intent.hotelType === 'resort' ? 'resorts' : 'hotels'
  const beach = !plain && intent.hotelWishes.some((w) => /beach/i.test(w)) ? 'beachfront ' : ''
  return `${beach}${kind} in ${area}`.trim()
}

/** Same property listed twice ("Puri Sedana Villa" + "Puri Sedana Villa - One-Bedroom Villa") → keep the first */
function dedupeHotels(list: HotelOption[]): HotelOption[] {
  const seen = new Set<string>()
  return list.filter((h) => {
    const base = h.name.split(/\s[-–|]\s/)[0].toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    if (seen.has(base)) return false
    seen.add(base)
    return true
  })
}

function toHotel(p: any): HotelOption | null {
  const perNight = Number(p?.rate_per_night?.extracted_lowest)
  if (!p?.name || !Number.isFinite(perNight) || perNight <= 0) return null
  const images = (Array.isArray(p?.images) ? p.images : []).map((i: any) => String(i?.original_image || i?.thumbnail || '')).filter((u: string) => /^https:\/\//.test(u)).slice(0, 5)
  const stars = Number(p?.extracted_hotel_class) || Number(String(p?.hotel_class || '').match(/\d/)?.[0]) || undefined
  return {
    id: String(p?.property_token || shortId(String(p.name))),
    name: String(p.name),
    type: p?.type ? String(p.type) : undefined,
    image: images[0],
    images,
    stars: stars && stars >= 1 && stars <= 5 ? stars : undefined,
    rating: Number(p?.overall_rating) || undefined,
    reviews: Number(p?.reviews) || undefined,
    locationRating: Number(p?.location_rating) || undefined,
    pricePerNight: Math.round(perNight),
    totalPrice: Number(p?.total_rate?.extracted_lowest) ? Math.round(Number(p.total_rate.extracted_lowest)) : undefined,
    amenities: (Array.isArray(p?.amenities) ? p.amenities : []).slice(0, 8).map(String),
    freeCancellation: Array.isArray(p?.prices) && p.prices.some((x: any) => x?.free_cancellation),
    checkIn: p?.check_in_time ? String(p.check_in_time) : undefined,
    checkOut: p?.check_out_time ? String(p.check_out_time) : undefined,
    nearby: (Array.isArray(p?.nearby_places) ? p.nearby_places : [])
      .slice(0, 2)
      .map((n: any) => {
        const t = n?.transportations?.[0]
        return [n?.name, t ? `${t.duration} by ${String(t.type || '').toLowerCase()}` : ''].filter(Boolean).join(' · ')
      })
      .filter(Boolean),
    lat: Number(p?.gps_coordinates?.latitude) || undefined,
    lng: Number(p?.gps_coordinates?.longitude) || undefined,
  }
}

export async function searchHotels(intent: TripIntent): Promise<HotelSearchResult> {
  const base = { fetchedAt: new Date().toISOString(), hotels: [] as HotelOption[] }
  if (!intent.destination) return { ...base, status: 'need_destination' }
  const mode = liveSearchMode()
  const q = hotelQuery(intent)
  if (mode === 'off') return { ...base, status: 'not_configured', query: q }
  if (mode === 'sample') return sampleHotels(intent, q)

  const checkOut = intent.returnDate || new Date(Date.parse(intent.departDate + 'T00:00:00Z') + intent.nights * 86_400_000).toISOString().slice(0, 10)
  const params = {
    engine: 'google_hotels',
    q,
    check_in_date: intent.departDate,
    check_out_date: checkOut,
    adults: String(intent.adults),
    children: intent.children ? String(intent.children) : undefined,
    children_ages: intent.children ? intent.childAges.join(',') : undefined,
    hotel_class: intent.hotelType === 'villa' ? undefined : intent.hotelStars.filter((s) => s >= 2).join(',') || undefined,
    rating: '7', // 3.5+ only — keeps poor properties out
    currency: 'INR',
    gl: 'in',
    hl: 'en',
  }
  const key = 'h:' + JSON.stringify(params)
  const hit = cached<HotelSearchResult>(key)
  if (hit) return hit

  // Google returns nothing when every filter can't be met at once ("beachfront" + 4-star in Phuket), so loosen
  // step by step: plain wording → no star filter → Google's own closest matches. Each step is one SerpApi search.
  const plainQ = hotelQuery(intent, true)
  const attempts: Array<{ params: typeof params; note?: string }> = [{ params }]
  if (plainQ !== q) attempts.push({ params: { ...params, q: plainQ }, note: `No exact match for “${q}” — showing the closest${params.hotel_class ? ` ${params.hotel_class.replace(/,/g, '/')}-star` : ''} ${plainQ.split(' in ')[0]} instead.` })
  if (params.hotel_class) attempts.push({ params: { ...params, q: plainQ, hotel_class: undefined }, note: `No ${params.hotel_class.replace(/,/g, '/')}-star stays free on these dates — showing other well-rated options.` })

  try {
    let closest: any[] = []
    for (const a of attempts) {
      const data = await serp(a.params)
      if (data?.error) {
        const msg = String(data.error)
        if (isNoResults(msg)) continue
        return { ...base, query: q, status: 'error', message: msg }
      }
      const hotels = dedupeHotels((data?.properties || []).map(toHotel).filter(Boolean) as HotelOption[]).slice(0, MAX_HOTELS)
      if (hotels.length) {
        const result: HotelSearchResult = { ...base, query: a.params.q, status: 'ok', hotels, note: a.note }
        remember(key, result)
        return result
      }
      if (!closest.length && Array.isArray(data?.non_matching_properties)) closest = data.non_matching_properties
    }
    const near = dedupeHotels(closest.map(toHotel).filter(Boolean) as HotelOption[]).slice(0, MAX_HOTELS)
    const result: HotelSearchResult = near.length
      ? { ...base, query: q, status: 'ok', hotels: near, note: `No exact match for “${q}” on these dates — these are the closest stays Google found.` }
      : { ...base, query: q, status: 'no_results' }
    remember(key, result)
    return result
  } catch (err) {
    const msg = (err as Error).message
    console.error('[ai-search] hotels failed:', msg)
    return { ...base, query: q, status: isNoResults(msg) ? 'no_results' : 'error', message: isNoResults(msg) ? undefined : 'Live hotel prices are not available right now.' }
  }
}
