/**
 * Sample flights and hotels for testing the AI Search page without a SerpApi key (TRAVEL_SEARCH_MOCK=1).
 * Results are clearly marked `sample: true` and the page shows a "Sample prices" badge. Hotel names are
 * made up on purpose. Never enable this in production.
 */
import type { FlightOption, FlightSearchResult, HotelOption, HotelSearchResult, TripIntent } from './types'

/** Small deterministic random generator so the same search shows the same sample */
function rng(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

const DOMESTIC = [
  { name: 'IndiGo', code: '6E' },
  { name: 'Air India', code: 'AI' },
  { name: 'Air India Express', code: 'IX' },
  { name: 'Akasa Air', code: 'QP' },
  { name: 'SpiceJet', code: 'SG' },
]
const INTERNATIONAL = [
  { name: 'IndiGo', code: '6E' },
  { name: 'Air India', code: 'AI' },
  { name: 'Singapore Airlines', code: 'SQ' },
  { name: 'Thai Airways', code: 'TG' },
  { name: 'Malaysia Airlines', code: 'MH' },
  { name: 'Emirates', code: 'EK' },
  { name: 'AirAsia', code: 'AK' },
]
const HUBS = [
  { id: 'SIN', name: 'Singapore Changi Airport' },
  { id: 'KUL', name: 'Kuala Lumpur International Airport' },
  { id: 'BKK', name: 'Suvarnabhumi Airport' },
  { id: 'DXB', name: 'Dubai International Airport' },
]
const DOMESTIC_HUBS = [
  { id: 'DEL', name: 'Indira Gandhi International Airport' },
  { id: 'BOM', name: 'Chhatrapati Shivaji Maharaj International Airport' },
  { id: 'BLR', name: 'Kempegowda International Airport' },
]

const pad = (n: number) => String(n).padStart(2, '0')
const at = (date: string, minutes: number) => {
  const t = Date.parse(date + 'T00:00:00Z') + minutes * 60_000
  const d = new Date(t)
  return `${d.toISOString().slice(0, 10)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

export function sampleFlights(intent: TripIntent): FlightSearchResult {
  const from = intent.origin!
  const to = intent.destination!
  const domestic = /india/i.test(to.country || '')
  const r = rng(`${from.iata}-${to.iata}-${intent.departDate}`)
  const airlines = domestic ? DOMESTIC : INTERNATIONAL
  const baseFare = (domestic ? 7000 : 22000) * (intent.returnDate ? 1.8 : 1) * (intent.cabin === 'business' ? 3.2 : intent.cabin === 'premium' ? 1.6 : 1)
  const flights: FlightOption[] = []
  for (let i = 0; i < 9; i++) {
    const a = airlines[Math.floor(r() * airlines.length)]
    const stops = intent.nonstop ? 0 : r() < 0.45 ? 0 : 1
    const dep = 300 + Math.floor(r() * 16) * 60 + (r() < 0.5 ? 30 : 0)
    const legA = (domestic ? 90 : 240) + Math.floor(r() * 90)
    const lay = stops ? 75 + Math.floor(r() * 240) : 0
    const legB = stops ? 100 + Math.floor(r() * 180) : 0
    const total = legA + lay + legB
    const hub = (domestic ? DOMESTIC_HUBS : HUBS).find((h) => h.id !== from.iata && h.id !== to.iata) || HUBS[0]
    const fromAp = { id: from.iata, name: `${from.city} Airport`, time: at(intent.departDate, dep) }
    const toAp = { id: to.iata || '', name: `${to.name} Airport`, time: at(intent.departDate, dep + total) }
    const segments = stops
      ? [
          { airline: a.name, flightNumber: `${a.code} ${100 + Math.floor(r() * 899)}`, from: fromAp, to: { ...hub, time: at(intent.departDate, dep + legA) }, durationMin: legA },
          { airline: a.name, flightNumber: `${a.code} ${100 + Math.floor(r() * 899)}`, from: { ...hub, time: at(intent.departDate, dep + legA + lay) }, to: toAp, durationMin: legB },
        ]
      : [{ airline: a.name, flightNumber: `${a.code} ${100 + Math.floor(r() * 899)}`, from: fromAp, to: toAp, durationMin: legA }]
    const price = Math.round((baseFare * (0.8 + r() * 0.7) * (stops ? 0.88 : 1.08)) / 50) * 50
    flights.push({
      id: `sample-${i}`,
      price,
      airlines: [a.name],
      depart: fromAp,
      arrive: toAp,
      durationMin: total,
      stops,
      layovers: stops ? [{ id: hub.id, name: hub.name, durationMin: lay, overnight: false }] : [],
      segments,
      best: i < 3,
    })
  }
  const prices = flights.map((f) => f.price).sort((x, y) => x - y)
  return {
    status: 'ok',
    flights,
    tripType: intent.returnDate ? 'round' : 'oneway',
    insight: { lowest: prices[0], level: 'typical', typicalRange: [prices[1], prices[prices.length - 2]] },
    fetchedAt: new Date().toISOString(),
    sample: true,
  }
}

const HOTEL_IMAGES = [
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=900&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=900&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=900&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=900&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=900&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=900&q=70&auto=format&fit=crop',
]
const NAME_PARTS = [['Lotus', 'Coral', 'Palm', 'Amber', 'Jade', 'Orchid', 'Saffron', 'Ivory', 'Monsoon'], ['Retreat', 'Resort & Spa', 'Pool Villas', 'Boutique Hotel', 'Suites', 'Grand Hotel']]
const AMENITIES = ['Free Wi-Fi', 'Breakfast', 'Pool', 'Spa', 'Air conditioning', 'Restaurant', 'Airport shuttle', 'Beach access', 'Fitness centre', 'Room service']

export function sampleHotels(intent: TripIntent, query: string): HotelSearchResult {
  const r = rng(`${query}-${intent.departDate}-${intent.adults}`)
  const nights = intent.nights || 1
  const hotels: HotelOption[] = []
  for (let i = 0; i < 9; i++) {
    const stars = intent.hotelStars.length ? intent.hotelStars[Math.floor(r() * intent.hotelStars.length)] : 3 + Math.floor(r() * 3)
    const perNight = Math.round(((stars === 5 ? 14000 : stars === 4 ? 7000 : 3500) * (0.75 + r() * 0.8)) / 50) * 50
    const name = `${NAME_PARTS[0][Math.floor(r() * NAME_PARTS[0].length)]} ${NAME_PARTS[1][Math.floor(r() * NAME_PARTS[1].length)]} (sample)`
    hotels.push({
      id: `sample-h${i}`,
      name,
      type: 'hotel',
      image: HOTEL_IMAGES[i % HOTEL_IMAGES.length],
      images: [HOTEL_IMAGES[i % HOTEL_IMAGES.length]],
      stars,
      rating: Math.round((3.8 + r() * 1.1) * 10) / 10,
      reviews: 120 + Math.floor(r() * 3800),
      pricePerNight: perNight,
      totalPrice: perNight * nights,
      amenities: AMENITIES.filter(() => r() < 0.5).slice(0, 6),
      freeCancellation: r() < 0.6,
      checkIn: '2:00 PM',
      checkOut: '12:00 PM',
      nearby: [],
    })
  }
  return { status: 'ok', hotels, query, fetchedAt: new Date().toISOString(), sample: true }
}
