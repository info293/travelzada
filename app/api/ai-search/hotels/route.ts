/**
 * POST /api/ai-search/hotels — live hotel prices for a TripIntent (from /api/ai-search/plan).
 * Body: { intent, activityId? }   Reply: HotelSearchResult (lib/travelSearch/types)
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 120 // up to 3 SerpApi calls when the first search has no exact match

import { NextResponse } from 'next/server'
import { clientIp, notePlannerActivity } from '@/lib/planner/records'
import { isRateLimited } from '@/lib/spamGuard'
import { sanitizeIntent } from '@/lib/travelSearch/intent'
import { searchHotels } from '@/lib/travelSearch/serpapi'

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  if (!body?.intent) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  if (isRateLimited(`ai-search-live:${clientIp(req)}`, 60, 10 * 60_000)) {
    return NextResponse.json({ error: 'You are searching very fast — please wait a minute and try again.' }, { status: 429 })
  }
  const intent = sanitizeIntent(body.intent, () => true)
  const result = await searchHotels(intent)

  if (body.activityId) {
    const cheapest = result.hotels.reduce<number | null>((m, h) => (m === null || h.pricePerNight < m ? h.pricePerNight : m), null)
    await notePlannerActivity(String(body.activityId).slice(0, 80), {
      'live.hotels': { status: result.status, query: result.query || null, count: result.hotels.length, cheapestPerNight: cheapest, sample: !!result.sample },
    })
  }
  return NextResponse.json(result)
}
