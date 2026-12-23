/**
 * POST /api/ai-search/flights — live flights for a TripIntent (from /api/ai-search/plan).
 * Body: { intent, activityId? }   Reply: FlightSearchResult (lib/travelSearch/types)
 * Prices are per adult; the page multiplies for the group.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextResponse } from 'next/server'
import { clientIp, notePlannerActivity } from '@/lib/planner/records'
import { isRateLimited } from '@/lib/spamGuard'
import { sanitizeIntent } from '@/lib/travelSearch/intent'
import { searchFlights } from '@/lib/travelSearch/serpapi'

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  if (!body?.intent) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  if (isRateLimited(`ai-search-live:${clientIp(req)}`, 60, 10 * 60_000)) {
    return NextResponse.json({ error: 'You are searching very fast — please wait a minute and try again.' }, { status: 429 })
  }
  const intent = sanitizeIntent(body.intent, () => true)
  const result = await searchFlights(intent)

  if (body.activityId) {
    const cheapest = result.flights.reduce<number | null>((m, f) => (m === null || f.price < m ? f.price : m), null)
    await notePlannerActivity(String(body.activityId).slice(0, 80), {
      'live.flights': {
        status: result.status,
        route: `${intent.origin?.iata || '?'}-${intent.destination?.iata || '?'}`,
        dates: [intent.departDate, intent.returnDate],
        count: result.flights.length,
        cheapestPerAdult: cheapest,
        sample: !!result.sample,
      },
    })
  }
  return NextResponse.json(result)
}
