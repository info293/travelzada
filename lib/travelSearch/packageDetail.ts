/**
 * AI Search: load the matched packages in full (day-by-day, stay, reviews, FAQs…) and work out how each one
 * lines up with the traveller's wishes. Server-side only.
 */
import { doc, getDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { OCCASION_WORDS, bestMonthsFor, matchesDestination, mentions, type ScoredPackage } from '@/lib/planner/scoring'
import type { MatchFacts, PackageDetail, TripIntent } from './types'

const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '')
const list = (v: unknown, max = 30): string[] =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\n|\|/) : [])
    .map((x) => str(x, 400))
    .filter(Boolean)
    .slice(0, max)

/**
 * Location_Breakup is free text written by people and AI. Handles "Ubud: 2 Nights", "3 nights in Krabi",
 * "Day 1-2: Krabi", "Bali for 3 days", "back to Bali for 2 days", "Srinagar → Pahalgam → Gulmarg".
 */
function parseStops(text: string, country = ''): PackageDetail['stops'] {
  const out: PackageDetail['stops'] = []
  for (const raw of text.split(/,|;|\||→|->/)) {
    let seg = raw.trim().replace(/^(?:and|then|back to|return to|returning to)\s+/i, '')
    let nights: number | null = null
    let m: RegExpMatchArray | null
    if ((m = seg.match(/^(.+?)\s*[:–-]\s*(\d+)\s*N(?:ight)?s?\b/i))) [seg, nights] = [m[1], Number(m[2])]
    else if ((m = seg.match(/^(\d+)\s*N(?:ight)?s?\s+(?:in|at)\s+(.+)$/i))) [seg, nights] = [m[2], Number(m[1])]
    else if ((m = seg.match(/^(.+?)\s+for\s+(\d+)\s*nights?\b/i))) [seg, nights] = [m[1], Number(m[2])]
    else if ((m = seg.match(/^(.+?)\s+for\s+\d+\s*days?\b/i))) seg = m[1]
    seg = seg.replace(/^day\s*[\d\s,&–-]+[:.)-]\s*/i, '').replace(/^(?:back to|return to)\s+/i, '').trim()
    if (!seg || seg.length > 40 || /^\d/.test(seg) || seg.toLowerCase() === country.toLowerCase()) continue
    out.push({ place: seg, nights: nights && nights > 0 && nights < 30 ? nights : null })
  }
  // One place without nights is not a route ("Bali, Indonesia")
  return out.length >= 2 || out.some((s) => s.nights) ? out.slice(0, 8) : []
}

function toDetail(id: string, p: any, scored: ScoredPackage): PackageDetail {
  const images = [str(p.Primary_Image_URL, 600), ...list(p.Gallery_Images, 8)].filter((u, i, a) => /^https?:\/\//.test(u) && a.indexOf(u) === i)
  const days = (Array.isArray(p.Day_Wise_Itinerary_Details) ? p.Day_Wise_Itinerary_Details : [])
    .slice(0, 21)
    .map((d: any, i: number) => ({ day: Number(d?.day) || i + 1, title: str(d?.title, 160), description: str(d?.description, 1500), activities: list(d?.activities, 10) }))
    .filter((d: { title: string; description: string }) => d.title || d.description)
  const itinerary = days.length
    ? days
    : scored.dayTitles.map((t, i) => ({ day: i + 1, title: t.replace(/^Day\s*\d+\s*:\s*/i, ''), description: '', activities: [] }))
  const policies = p.Booking_Policies && typeof p.Booking_Policies === 'object' ? p.Booking_Policies : {}
  return {
    id,
    code: str(p.Destination_ID, 40),
    name: scored.name,
    destination: scored.destination,
    country: scored.country,
    url: scored.url,
    images,
    imageAlt: str(p.Image_Alt_Text, 200) || scored.name,
    nights: scored.nights,
    days: scored.days,
    pricePerPerson: scored.pricePerPerson,
    stars: scored.stars,
    starLabel: scored.starLabel,
    stayType: str(p.Stay_Type, 60),
    mealPlan: scored.mealPlan,
    transfer: str(p.Transfer_Type, 60),
    overview: str(p.Overview, 3000),
    highlights: list(p.Highlights, 12),
    stops: parseStops(str(p.Location_Breakup, 400), scored.country),
    hotelNotes: str(p.Hotel_Examples, 1200).split(/;|\|/).map((s) => s.trim()).filter(Boolean).slice(0, 6),
    itinerary,
    inclusions: scored.inclusions.slice(0, 25),
    exclusions: scored.exclusions.slice(0, 20),
    reviews: (Array.isArray(p.Guest_Reviews) ? p.Guest_Reviews : [])
      .map((r: any) => ({ name: str(r?.name, 60), content: str(r?.content, 900), date: str(r?.date, 40), rating: Number(String(r?.rating || '').match(/[\d.]+/)?.[0]) || null }))
      .filter((r: { content: string }) => r.content)
      .slice(0, 8),
    faqs: (Array.isArray(p.FAQ_Items) ? p.FAQ_Items : [])
      .map((f: any) => ({ question: str(f?.question, 300), answer: str(f?.answer, 1500) }))
      .filter((f: { question: string; answer: string }) => f.question && f.answer)
      .slice(0, 10),
    whyBook: (Array.isArray(p.Why_Book_With_Us) ? p.Why_Book_With_Us : [])
      .map((w: any) => ({ label: str(w?.label, 120), description: str(w?.description, 500) }))
      .filter((w: { label: string }) => w.label)
      .slice(0, 6),
    policies: { booking: list(policies.booking, 10), payment: list(policies.payment, 10), cancellation: list(policies.cancellation, 10) },
    occasions: scored.occasions,
    seasonality: str(p.Seasonality, 120),
  }
}

/** Full details for the matched packages (one Firestore read each), in the same order */
export async function loadPackageDetails(scored: ScoredPackage[]): Promise<Record<string, PackageDetail>> {
  const out: Record<string, PackageDetail> = {}
  const snaps = await Promise.all(scored.map((s) => getDoc(doc(db, 'packages', s.id)).catch(() => null)))
  snaps.forEach((snap, i) => {
    if (snap?.exists()) out[scored[i].id] = toDetail(snap.id, snap.data(), scored[i])
  })
  return out
}

/** Which of their wishes this package meets — the same matching the scoring engine uses */
export function matchFacts(pkg: ScoredPackage, intent: TripIntent, stayType = ''): MatchFacts {
  const wanted = [intent.destination?.name, ...intent.packageDestinations].filter(Boolean) as string[]
  const month = Number(intent.departDate.slice(5, 7)) || 0
  const best = bestMonthsFor(pkg)
  const occasion = intent.occasion
  const re = occasion ? OCCASION_WORDS[occasion] || new RegExp(occasion, 'i') : null

  const wishes = [...intent.hotelWishes]
  if (intent.hotelType === 'villa' && !wishes.some((w) => /villa/i.test(w))) wishes.unshift('villa')
  if (intent.hotelType === 'resort' && !wishes.some((w) => /resort/i.test(w))) wishes.unshift('resort')
  const hay = `${pkg.searchText} ${stayType}`.toLowerCase()

  return {
    destinationHit: !wanted.length || wanted.some((w) => matchesDestination(pkg, w)),
    seasonHit: best && month ? best.includes(month) : null,
    occasionHit: re ? pkg.occasions.some((o) => re.test(o)) || re.test(pkg.name) || re.test(pkg.searchText) : null,
    wishes: wishes.slice(0, 5).map((wish) => ({ wish, hit: mentions(hay, wish) })),
  }
}
