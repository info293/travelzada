/**
 * AI Search (prompt → flights + hotels + Travelzada packages) — shapes shared by the API and the browser.
 * Keep this file free of server-only imports.
 */

export type Cabin = 'economy' | 'premium' | 'business' | 'first'

/** What we understood from the traveller's prompt, after filling sensible defaults */
export interface TripIntent {
  prompt: string
  origin: { city: string; iata: string } | null
  /** Origin guessed from the visitor's location, not typed */
  originAssumed: boolean
  destination: {
    name: string
    country: string
    /** Nearest commercial airport (null = we could not tell) */
    iata: string | null
    /** Where to look for hotels, e.g. "Seminyak, Bali" */
    hotelArea: string
  } | null
  /** YYYY-MM-DD */
  departDate: string
  /** YYYY-MM-DD, null = one way */
  returnDate: string | null
  nights: number
  /** No exact dates in the prompt — we picked them */
  datesAssumed: boolean
  adults: number
  children: number
  childAges: number[]
  cabin: Cabin
  nonstop: boolean
  hotelStars: number[]
  hotelType: 'hotel' | 'resort' | 'villa' | 'any'
  hotelWishes: string[]
  /** Total budget for everyone (INR) */
  budgetTotal: number | null
  occasion: string | null
  /** Destinations we sell, for package matching */
  packageDestinations: string[]
  /** A place they asked for that we have no packages for (flights/hotels still work) */
  unsupportedDestination: string | null
}

export type LiveStatus = 'ok' | 'no_results' | 'need_origin' | 'need_destination' | 'not_configured' | 'error'

export interface FlightSegment {
  airline: string
  flightNumber: string
  from: { id: string; name: string; time: string }
  to: { id: string; name: string; time: string }
  durationMin: number
  airplane?: string
  legroom?: string
}

export interface FlightOption {
  id: string
  /** Round-trip (or one-way) price for ONE adult, INR */
  price: number
  airlines: string[]
  airlineLogo?: string
  depart: { id: string; name: string; time: string }
  arrive: { id: string; name: string; time: string }
  durationMin: number
  stops: number
  layovers: Array<{ id: string; name: string; durationMin: number; overnight?: boolean }>
  segments: FlightSegment[]
  /** Listed by Google among the "best" flights */
  best: boolean
  emissionsDiffPercent?: number
  extensions?: string[]
}

export interface PriceInsight {
  lowest?: number
  level?: string // low | typical | high
  typicalRange?: [number, number]
}

export interface FlightSearchResult {
  status: LiveStatus
  flights: FlightOption[]
  insight?: PriceInsight | null
  /** One-way or round trip price */
  tripType: 'round' | 'oneway'
  fetchedAt: string
  /** Test data (TRAVEL_SEARCH_MOCK=1) */
  sample?: boolean
  message?: string
}

export interface HotelOption {
  id: string
  name: string
  type?: string
  image?: string
  images: string[]
  stars?: number
  rating?: number
  reviews?: number
  locationRating?: number
  /** Lowest price per night incl. taxes, INR */
  pricePerNight: number
  /** Whole stay, INR */
  totalPrice?: number
  amenities: string[]
  freeCancellation: boolean
  checkIn?: string
  checkOut?: string
  nearby: string[]
  lat?: number
  lng?: number
}

export interface HotelSearchResult {
  status: LiveStatus
  hotels: HotelOption[]
  query?: string
  fetchedAt: string
  sample?: boolean
  message?: string
  /** Shown above the results when we had to loosen the search (no exact match) */
  note?: string
}

/* ───────────── The matched package, in full (AI Search "perfect match") ───────────── */

export interface PackageDay {
  day: number
  title: string
  description: string
  activities: string[]
}

export interface PackageDetail {
  id: string
  code: string
  name: string
  destination: string
  country: string
  url: string
  images: string[]
  imageAlt: string
  nights: number
  days: number
  pricePerPerson: number
  stars: number
  starLabel: string
  stayType: string
  mealPlan: string
  transfer: string
  overview: string
  highlights: string[]
  /** "Ubud: 2 Nights, Gili Air: 2 Nights" → [{ place: 'Ubud', nights: 2 }, …] */
  stops: Array<{ place: string; nights: number | null }>
  hotelNotes: string[]
  itinerary: PackageDay[]
  inclusions: string[]
  exclusions: string[]
  reviews: Array<{ name: string; content: string; date: string; rating: number | null }>
  faqs: Array<{ question: string; answer: string }>
  whyBook: Array<{ label: string; description: string }>
  policies: { booking: string[]; payment: string[]; cancellation: string[] }
  occasions: string[]
  seasonality: string
}

/** How the package lines up with what they asked for (server-side, same rules as the scoring engine) */
export interface MatchFacts {
  destinationHit: boolean
  /** Travel month is a good time to go (null = we don't know) */
  seasonHit: boolean | null
  /** null = they didn't mention an occasion */
  occasionHit: boolean | null
  wishes: Array<{ wish: string; hit: boolean }>
}
