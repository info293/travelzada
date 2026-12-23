/**
 * Prompt → TripIntent (server-side).
 *
 * Claude reads the traveller's sentence ("Delhi to Bali in March, 5 nights, pool villa, under 1.5 lakh") and
 * returns structured fields. We then fill sensible defaults — couple trip (2 adults), dates in the month they
 * named (or ~30 days out), departure city from the visitor's location — and mark what we assumed so the page
 * can say "we assumed … — change?". If AI is down, a small rule-based parser keeps the search working.
 */
import { askJson, S } from '@/lib/planner/ai'
import { findKnownDestination, findOriginCity, isIata } from './places'
import type { Cabin, TripIntent } from './types'

const OCCASIONS = ['honeymoon', 'anniversary', 'birthday', 'proposal', 'babymoon', 'getaway'] as const
const CABINS: Cabin[] = ['economy', 'premium', 'business', 'first']
const DEFAULT_NIGHTS = 5
const MAX_DAYS_AHEAD = 330 // airlines rarely sell further out

/* ───────────────────────────── dates (Indian calendar day) ───────────────────────────── */

const DAY = 86_400_000
/** Today's date in India as a UTC-midnight timestamp */
function todayIst(): number {
  const now = new Date(Date.now() + 330 * 60_000)
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
}
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10)
const parseYmd = (s: unknown): number | null => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const t = Date.parse(s + 'T00:00:00Z')
  return Number.isFinite(t) ? t : null
}
export const addDays = (date: string, n: number) => ymd((parseYmd(date) ?? todayIst()) + n * DAY)
export const nightsBetween = (a: string, b: string) => Math.round(((parseYmd(b) ?? 0) - (parseYmd(a) ?? 0)) / DAY)

/** A date that is bookable: at least tomorrow, at most ~11 months out */
function clampDate(t: number): number {
  const today = todayIst()
  return Math.min(Math.max(t, today + DAY), today + MAX_DAYS_AHEAD * DAY)
}

/** A sensible start date inside the month they named (this year if still ahead, else next year) */
function dateInMonth(month: number): number {
  const today = todayIst()
  const d = new Date(today)
  let year = d.getUTCFullYear()
  if (month - 1 < d.getUTCMonth()) year++
  let t = Date.UTC(year, month - 1, 10)
  if (t < today + 7 * DAY) t = today + 10 * DAY // same month: ~10 days from now
  return clampDate(t)
}

/* ───────────────────────────── AI parsing ───────────────────────────── */

interface Parsed {
  originCity: string
  originIata: string
  destinationName: string
  destinationCountry: string
  destinationIata: string
  hotelArea: string
  departDate: string
  returnDate: string
  month: number | null
  nights: number | null
  oneWay: boolean
  adults: number | null
  children: number | null
  childAges: number[]
  cabin: Cabin
  nonstop: boolean
  hotelStars: number[]
  hotelType: 'hotel' | 'resort' | 'villa' | 'any'
  hotelWishes: string[]
  budgetTotal: number | null
  budgetPerPerson: number | null
  occasion: string
  packageDestinations: string[]
}

const SCHEMA = S.obj({
  originCity: S.str('City they fly FROM if said, e.g. "Delhi". "" if not said'),
  originIata: S.str('Main airport code of that city, e.g. DEL, BOM, BLR. "" if no origin'),
  destinationName: S.str('Main place they want to go, e.g. "Bali", "Gulmarg", "Phuket". "" if no specific place (e.g. "a beach somewhere")'),
  destinationCountry: S.str('Country of that place, "" if none'),
  destinationIata: S.str('Nearest commercial airport code with flights from India, e.g. Bali → DPS, Munnar → COK, Gulmarg → SXR, Havelock → IXZ, Maldives → MLE. "" if none'),
  hotelArea: S.str('Town/area to search hotels in, as typed into Google Hotels, e.g. "Seminyak, Bali" or "Gulmarg". For a multi-stop trip, the first stop. "" if no place'),
  departDate: S.str('YYYY-MM-DD only when they gave a specific start day ("12 March", "next Friday", "15-20 Feb"). "" otherwise'),
  returnDate: S.str('YYYY-MM-DD only when they gave a specific end day. "" otherwise'),
  month: S.numOrNull('Travel month 1-12 when they named a month or season but no exact day ("in March", "this winter" → 12). null otherwise'),
  nights: S.numOrNull('Number of nights. "6 days" = 5 nights, "a week" = 7 nights, "weekend" = 2 nights. null if not said'),
  oneWay: S.bool('true only if they said one way'),
  adults: S.numOrNull('Adults travelling. "couple", "me and my wife", "honeymoon" = 2. null if not said'),
  children: S.numOrNull('Children (under 12) if said, else null'),
  childAges: S.arr(S.num(), 'Ages of the children if said'),
  cabin: S.enum(CABINS, 'Flight cabin. economy unless they asked for premium economy / business / first'),
  nonstop: S.bool('true if they asked for direct / non-stop flights'),
  hotelStars: S.arr(S.num(), 'Hotel star ratings wanted, any of 3, 4, 5. "luxury" = [5], "budget" = [3]. Empty if not said'),
  hotelType: S.enum(['hotel', 'resort', 'villa', 'any'], 'villa if they want a (pool) villa, resort if they said resort, else any'),
  hotelWishes: S.arr(S.str(), 'Short stay wishes, e.g. "private pool", "beachfront", "sea view", "near the mall road"'),
  budgetTotal: S.numOrNull('Total budget in INR when they said total / for both / overall. "1.5 lakh" = 150000, "60k" = 60000'),
  budgetPerPerson: S.numOrNull('Budget in INR per person when they said each / per person / pp'),
  occasion: S.enum([...OCCASIONS, 'none'], 'Trip occasion'),
  packageDestinations: S.arr(S.str(), 'Destinations from the SOLD list that fit (the place, or e.g. beach wishes → SOLD beach destinations). Exact SOLD names. Empty if none fit'),
})

function system(sold: string[]) {
  const today = ymd(todayIst())
  const weekday = new Date(todayIst()).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })
  return `You read a traveller's message and fill in trip search fields for Travelzada, an Indian travel company. Most travellers are Indian couples flying from Indian cities.
Today is ${weekday}, ${today} (India). Resolve relative dates ("next Friday", "15th", "Diwali week") to real dates after today.

Destinations we SELL as packages (exact names): ${sold.join(', ') || 'none'}.

Rules:
- Fill only what the traveller said or clearly implied. Leave fields empty / null instead of guessing (we add defaults ourselves).
- Airport codes must be real IATA codes. For places without an airport give the nearest airport travellers use.
- "1.5 lakh" / "1.5L" = 150000, "60k" = 60000, "1 lac" = 100000. Above 1 lakh with no "per person" usually means total.
- packageDestinations must only use SOLD names; map synonyms (Phuket/Krabi → the Thailand one, Srinagar/Gulmarg → Kashmir, Munnar → Kerala, Udaipur/Jaipur → Rajasthan, Havelock → Andaman).`
}

/* ───────────────────────────── rule-based fallback ───────────────────────────── */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function fallbackParse(prompt: string, sold: string[]): Parsed {
  const q = prompt.toLowerCase()
  // "from Delhi" / "Delhi to Bali"
  const fromMatch = q.match(/from\s+([a-z ]{3,20}?)(?:\s+to\b|[,.]|$)/) || q.match(/^([a-z ]{3,20}?)\s+to\s+/)
  const origin = fromMatch ? findOriginCity(fromMatch[1]) : null
  const toPart = q.match(/\bto\s+([a-z ]{3,30})/)?.[1] || q
  const dest = findKnownDestination(toPart) || findKnownDestination(q)
  const n = q.match(/(\d{1,2})\s*(?:n\b|nights?)/)
  const d = q.match(/(\d{1,2})\s*days?/)
  const m = q.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b/)
  const people = q.match(/(\d+)\s*(?:people|adults|persons|pax|of us)/)
  const money = q.match(/(\d+(?:\.\d+)?)\s*(k|lakhs?|lacs?|l)\b/)
  let budget: number | null = null
  if (money) budget = parseFloat(money[1]) * (money[2].startsWith('l') ? 100000 : 1000)
  const perPerson = /each|per person|pp\b|per head/.test(q)
  return {
    originCity: origin?.city || '',
    originIata: origin?.iata || '',
    destinationName: dest?.name || '',
    destinationCountry: dest?.country || '',
    destinationIata: dest?.iata || '',
    hotelArea: dest?.hotelArea || '',
    departDate: '',
    returnDate: '',
    month: m ? MONTHS.indexOf(m[1].slice(0, 3)) + 1 : null,
    nights: n ? +n[1] : d ? Math.max(1, +d[1] - 1) : /\bweek\b/.test(q) ? 7 : null,
    oneWay: /one[ -]?way/.test(q),
    adults: people ? +people[1] : null,
    children: null,
    childAges: [],
    cabin: /business/.test(q) ? 'business' : 'economy',
    nonstop: /direct|non[ -]?stop/.test(q),
    hotelStars: Array.from(new Set(Array.from(q.matchAll(/([345])\s*-?\s*star/g)).map((x) => +x[1]))),
    hotelType: /villa/.test(q) ? 'villa' : /resort/.test(q) ? 'resort' : 'any',
    hotelWishes: [/private pool/.test(q) ? 'private pool' : '', /beach/.test(q) ? 'beachfront' : ''].filter(Boolean),
    budgetTotal: budget && !perPerson ? budget : null,
    budgetPerPerson: budget && perPerson ? budget : null,
    occasion: /honeymoon/.test(q) ? 'honeymoon' : /anniversar/.test(q) ? 'anniversary' : /birthday/.test(q) ? 'birthday' : 'none',
    packageDestinations: dest ? sold.filter((s) => dest.match.test(s.toLowerCase()) || s.toLowerCase().includes(dest.name.toLowerCase())) : [],
  }
}

/* ───────────────────────────── build + sanitise ───────────────────────────── */

const num = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''))
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : null
}
const str = (v: unknown, max = 80) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const strList = (v: unknown, n = 5, max = 40) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : [])

interface BuildContext {
  prompt: string
  /** Is this one of the destinations we sell? */
  isSold: (name: string) => boolean
  /** Visitor's city from the hosting platform (e.g. Vercel's x-vercel-ip-city) */
  ipCity?: string | null
}

function fromParsed(p: Parsed, ctx: BuildContext): TripIntent {
  const today = todayIst()

  // Origin: what they typed → the visitor's city → ask on the page
  let origin: TripIntent['origin'] = null
  let originAssumed = false
  const typed = findOriginCity(p.originCity)
  if (isIata(p.originIata)) origin = { city: str(p.originCity) || typed?.city || p.originIata, iata: p.originIata }
  else if (typed) origin = { city: typed.city, iata: typed.iata }
  if (!origin && ctx.ipCity) {
    const guess = findOriginCity(ctx.ipCity)
    if (guess) {
      origin = { city: guess.city, iata: guess.iata }
      originAssumed = true
    }
  }

  // Destination: AI fields, checked against the places we know
  let destination: TripIntent['destination'] = null
  const name = str(p.destinationName)
  if (name) {
    const known = findKnownDestination(name)
    destination = {
      name,
      country: str(p.destinationCountry) || known?.country || '',
      iata: isIata(p.destinationIata) ? p.destinationIata : known?.iata || null,
      hotelArea: str(p.hotelArea) || known?.hotelArea || name,
    }
  }

  // Dates
  const adults = num(p.adults, 1, 9) ?? 2
  const children = num(p.children, 0, 6) ?? 0
  let nights = num(p.nights, 1, 30)
  let depart = parseYmd(p.departDate)
  let ret = parseYmd(p.returnDate)
  let datesAssumed = false
  if (depart && ret && ret > depart && !nights) nights = Math.round((ret - depart) / DAY)
  nights = nights ?? DEFAULT_NIGHTS
  if (depart) depart = clampDate(depart)
  else {
    const month = num(p.month, 1, 12)
    depart = month ? dateInMonth(month) : clampDate(today + 30 * DAY)
    datesAssumed = true
    // "a weekend in Goa" → leave on a Friday
    if (nights <= 3 && /week\s*-?\s*end/i.test(ctx.prompt)) depart += ((5 - new Date(depart).getUTCDay() + 7) % 7) * DAY
  }
  if (!ret || ret <= depart) ret = depart + nights * DAY
  else nights = Math.round((ret - depart) / DAY)

  const budgetPP = num(p.budgetPerPerson, 1000, 10_000_000)
  const budgetTotal = num(p.budgetTotal, 1000, 50_000_000) ?? (budgetPP ? budgetPP * (adults + children) : null)
  const packageDestinations = strList(p.packageDestinations, 4).filter(ctx.isSold)

  return {
    prompt: ctx.prompt,
    origin,
    originAssumed,
    destination,
    departDate: ymd(depart),
    returnDate: p.oneWay ? null : ymd(ret),
    nights,
    datesAssumed,
    adults,
    children,
    childAges: Array.from({ length: children }, (_, i) => num(p.childAges?.[i], 1, 17) ?? 8),
    cabin: CABINS.includes(p.cabin) ? p.cabin : 'economy',
    nonstop: !!p.nonstop,
    hotelStars: Array.from(new Set((p.hotelStars || []).map(Number).filter((s) => s >= 2 && s <= 5))).sort(),
    hotelType: ['hotel', 'resort', 'villa'].includes(p.hotelType) ? p.hotelType : 'any',
    hotelWishes: strList(p.hotelWishes, 4),
    budgetTotal,
    occasion: (OCCASIONS as readonly string[]).includes(p.occasion) ? p.occasion : null,
    packageDestinations,
    unsupportedDestination: destination && !packageDestinations.length && !ctx.isSold(destination.name) ? destination.name : null,
  }
}

/** Read the prompt. Never throws: falls back to the rule-based parser. */
export async function parseTrip(prompt: string, sold: string[], ctx: Omit<BuildContext, 'prompt'>): Promise<{ intent: TripIntent; aiParsed: boolean }> {
  let parsed: Parsed
  let aiParsed = false
  try {
    parsed = await askJson<Parsed>({ label: 'ai-search-parse', effort: 'low', maxTokens: 900, system: system(sold), content: prompt, schema: SCHEMA })
    aiParsed = true
  } catch {
    parsed = fallbackParse(prompt, sold)
  }
  return { intent: fromParsed(parsed, { ...ctx, prompt }), aiParsed }
}

/** Make an intent sent back by the browser (after the traveller edited it) safe to use */
export function sanitizeIntent(raw: any, isSold: (name: string) => boolean): TripIntent {
  const r = raw && typeof raw === 'object' ? raw : {}
  const o = r.origin && isIata(r.origin.iata) ? { city: str(r.origin.city) || r.origin.iata, iata: r.origin.iata } : null
  const d =
    r.destination && str(r.destination.name)
      ? {
          name: str(r.destination.name),
          country: str(r.destination.country),
          iata: isIata(r.destination.iata) ? r.destination.iata : null,
          hotelArea: str(r.destination.hotelArea) || str(r.destination.name),
        }
      : null
  let depart = parseYmd(r.departDate) ?? todayIst() + 30 * DAY
  depart = clampDate(depart)
  let ret = r.returnDate === null ? null : parseYmd(r.returnDate)
  const nights = num(r.nights, 1, 30) ?? DEFAULT_NIGHTS
  if (r.returnDate !== null && (!ret || ret <= depart)) ret = depart + nights * DAY
  const children = num(r.children, 0, 6) ?? 0
  const packageDestinations = strList(r.packageDestinations, 4).filter(isSold)
  return {
    prompt: str(r.prompt, 500),
    origin: o,
    originAssumed: !!r.originAssumed && !!o,
    destination: d,
    departDate: ymd(depart),
    returnDate: ret ? ymd(ret) : null,
    nights: ret ? Math.round((ret - depart) / DAY) : nights,
    datesAssumed: !!r.datesAssumed,
    adults: num(r.adults, 1, 9) ?? 2,
    children,
    childAges: Array.from({ length: children }, (_, i) => num(r.childAges?.[i], 1, 17) ?? 8),
    cabin: CABINS.includes(r.cabin) ? r.cabin : 'economy',
    nonstop: !!r.nonstop,
    hotelStars: Array.from(new Set((Array.isArray(r.hotelStars) ? r.hotelStars : []).map(Number).filter((s: number) => s >= 2 && s <= 5))).sort() as number[],
    hotelType: ['hotel', 'resort', 'villa'].includes(r.hotelType) ? r.hotelType : 'any',
    hotelWishes: strList(r.hotelWishes, 4),
    budgetTotal: num(r.budgetTotal, 1000, 50_000_000),
    occasion: (OCCASIONS as readonly string[]).includes(r.occasion) ? r.occasion : null,
    packageDestinations,
    unsupportedDestination: d && !packageDestinations.length && !isSold(d.name) ? d.name : null,
  }
}
