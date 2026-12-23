/**
 * Airports we know without asking the AI: Indian departure cities and the places we sell / people ask for most.
 * Used to check the AI's airport codes, guess the visitor's departure city, and as a fallback when AI is down.
 * Browser-safe.
 */

export interface OriginCity {
  city: string
  iata: string
  aliases?: string[]
}

export const ORIGIN_CITIES: OriginCity[] = [
  { city: 'Delhi', iata: 'DEL', aliases: ['new delhi', 'ncr', 'gurgaon', 'gurugram', 'noida', 'faridabad', 'ghaziabad'] },
  { city: 'Mumbai', iata: 'BOM', aliases: ['bombay', 'navi mumbai', 'thane'] },
  { city: 'Bengaluru', iata: 'BLR', aliases: ['bangalore'] },
  { city: 'Hyderabad', iata: 'HYD', aliases: ['secunderabad'] },
  { city: 'Chennai', iata: 'MAA', aliases: ['madras'] },
  { city: 'Kolkata', iata: 'CCU', aliases: ['calcutta'] },
  { city: 'Ahmedabad', iata: 'AMD', aliases: ['gandhinagar'] },
  { city: 'Pune', iata: 'PNQ' },
  { city: 'Jaipur', iata: 'JAI' },
  { city: 'Kochi', iata: 'COK', aliases: ['cochin', 'ernakulam'] },
  { city: 'Lucknow', iata: 'LKO' },
  { city: 'Chandigarh', iata: 'IXC', aliases: ['mohali', 'panchkula'] },
  { city: 'Goa', iata: 'GOI', aliases: ['panaji', 'margao', 'vasco'] },
  { city: 'Indore', iata: 'IDR' },
  { city: 'Bhubaneswar', iata: 'BBI' },
  { city: 'Patna', iata: 'PAT' },
  { city: 'Guwahati', iata: 'GAU' },
  { city: 'Nagpur', iata: 'NAG' },
  { city: 'Coimbatore', iata: 'CJB' },
  { city: 'Thiruvananthapuram', iata: 'TRV', aliases: ['trivandrum'] },
  { city: 'Varanasi', iata: 'VNS', aliases: ['banaras', 'benares'] },
  { city: 'Surat', iata: 'STV' },
  { city: 'Vadodara', iata: 'BDQ', aliases: ['baroda'] },
  { city: 'Amritsar', iata: 'ATQ' },
  { city: 'Srinagar', iata: 'SXR' },
  { city: 'Bhopal', iata: 'BHO' },
  { city: 'Raipur', iata: 'RPR' },
  { city: 'Ranchi', iata: 'IXR' },
  { city: 'Visakhapatnam', iata: 'VTZ', aliases: ['vizag'] },
  { city: 'Mangaluru', iata: 'IXE', aliases: ['mangalore'] },
  { city: 'Udaipur', iata: 'UDR' },
  { city: 'Dehradun', iata: 'DED' },
]

/** Shown as quick picks for "Flying from?" */
export const POPULAR_ORIGINS = ORIGIN_CITIES.slice(0, 8)

export interface KnownDestination {
  name: string
  country: string
  iata: string
  hotelArea: string
  match: RegExp
}

/** Order matters: more specific places first */
export const KNOWN_DESTINATIONS: KnownDestination[] = [
  { name: 'Seminyak', country: 'Indonesia', iata: 'DPS', hotelArea: 'Seminyak, Bali', match: /seminyak/ },
  { name: 'Ubud', country: 'Indonesia', iata: 'DPS', hotelArea: 'Ubud, Bali', match: /\bubud\b/ },
  { name: 'Bali', country: 'Indonesia', iata: 'DPS', hotelArea: 'Bali', match: /\bbali\b|nusa (penida|dua)|kuta|uluwatu/ },
  { name: 'Krabi', country: 'Thailand', iata: 'KBV', hotelArea: 'Krabi', match: /krabi|ao nang|phi phi/ },
  { name: 'Phuket', country: 'Thailand', iata: 'HKT', hotelArea: 'Phuket', match: /phuket|patong/ },
  { name: 'Bangkok', country: 'Thailand', iata: 'BKK', hotelArea: 'Bangkok', match: /bangkok|pattaya|thailand/ },
  { name: 'Singapore', country: 'Singapore', iata: 'SIN', hotelArea: 'Singapore', match: /singapore/ },
  { name: 'Kuala Lumpur', country: 'Malaysia', iata: 'KUL', hotelArea: 'Kuala Lumpur', match: /kuala lumpur|malaysia/ },
  { name: 'Langkawi', country: 'Malaysia', iata: 'LGK', hotelArea: 'Langkawi', match: /langkawi/ },
  { name: 'Baku', country: 'Azerbaijan', iata: 'GYD', hotelArea: 'Baku', match: /baku|azerbaijan/ },
  { name: 'Dubai', country: 'United Arab Emirates', iata: 'DXB', hotelArea: 'Dubai', match: /dubai/ },
  { name: 'Abu Dhabi', country: 'United Arab Emirates', iata: 'AUH', hotelArea: 'Abu Dhabi', match: /abu dhabi/ },
  { name: 'Maldives', country: 'Maldives', iata: 'MLE', hotelArea: 'Maldives', match: /maldives|male\b/ },
  { name: 'Mauritius', country: 'Mauritius', iata: 'MRU', hotelArea: 'Mauritius', match: /mauritius/ },
  { name: 'Sri Lanka', country: 'Sri Lanka', iata: 'CMB', hotelArea: 'Colombo', match: /sri lanka|colombo/ },
  { name: 'Kathmandu', country: 'Nepal', iata: 'KTM', hotelArea: 'Kathmandu', match: /nepal|kathmandu/ },
  { name: 'Ho Chi Minh City', country: 'Vietnam', iata: 'SGN', hotelArea: 'Ho Chi Minh City', match: /ho chi minh|saigon/ },
  { name: 'Hanoi', country: 'Vietnam', iata: 'HAN', hotelArea: 'Hanoi', match: /hanoi|ha long|vietnam/ },
  { name: 'Gulmarg', country: 'India', iata: 'SXR', hotelArea: 'Gulmarg', match: /gulmarg/ },
  { name: 'Pahalgam', country: 'India', iata: 'SXR', hotelArea: 'Pahalgam', match: /pahalgam/ },
  { name: 'Kashmir', country: 'India', iata: 'SXR', hotelArea: 'Srinagar', match: /kashmir|srinagar/ },
  { name: 'Leh Ladakh', country: 'India', iata: 'IXL', hotelArea: 'Leh', match: /ladakh|\bleh\b/ },
  { name: 'Munnar', country: 'India', iata: 'COK', hotelArea: 'Munnar', match: /munnar/ },
  { name: 'Alleppey', country: 'India', iata: 'COK', hotelArea: 'Alleppey', match: /alleppey|alappuzha|backwater/ },
  { name: 'Kerala', country: 'India', iata: 'COK', hotelArea: 'Kochi', match: /kerala/ },
  { name: 'Udaipur', country: 'India', iata: 'UDR', hotelArea: 'Udaipur', match: /udaipur/ },
  { name: 'Jaisalmer', country: 'India', iata: 'JSA', hotelArea: 'Jaisalmer', match: /jaisalmer/ },
  { name: 'Jaipur', country: 'India', iata: 'JAI', hotelArea: 'Jaipur', match: /jaipur|rajasthan/ },
  { name: 'Havelock Island', country: 'India', iata: 'IXZ', hotelArea: 'Havelock Island', match: /havelock|swaraj dweep/ },
  { name: 'Andaman', country: 'India', iata: 'IXZ', hotelArea: 'Port Blair', match: /andaman|port blair/ },
  { name: 'Goa', country: 'India', iata: 'GOI', hotelArea: 'North Goa', match: /\bgoa\b/ },
  { name: 'Manali', country: 'India', iata: 'KUU', hotelArea: 'Manali', match: /manali/ },
  { name: 'Paris', country: 'France', iata: 'CDG', hotelArea: 'Paris', match: /paris/ },
  { name: 'London', country: 'United Kingdom', iata: 'LHR', hotelArea: 'London', match: /london/ },
  { name: 'Zurich', country: 'Switzerland', iata: 'ZRH', hotelArea: 'Interlaken', match: /switzerland|zurich|interlaken/ },
]

const norm = (s: string) => String(s || '').toLowerCase().trim()

export const isIata = (s: unknown): s is string => typeof s === 'string' && /^[A-Z]{3}$/.test(s)

export function findOriginCity(text: string): OriginCity | null {
  const t = norm(text)
  if (!t) return null
  return (
    ORIGIN_CITIES.find((c) => norm(c.city) === t || c.iata.toLowerCase() === t || c.aliases?.includes(t)) ||
    ORIGIN_CITIES.find((c) => t.includes(norm(c.city)) || c.aliases?.some((a) => t.includes(a))) ||
    null
  )
}

export function findKnownDestination(text: string): KnownDestination | null {
  const t = norm(text)
  return t ? KNOWN_DESTINATIONS.find((d) => d.match.test(t)) || null : null
}
