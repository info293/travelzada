/**
 * POST /api/ai-search/plan — AI Search step 1: understand the prompt and match our packages.
 *
 * Body: { prompt } (new search, read by AI) or { intent } (traveller edited the trip bar: no AI, just re-match)
 *       + { sessionId?, honeypot? }
 * Reply: { intent: TripIntent, packages: PlannerMatch[], details: {id → PackageDetail}, facts: {id → MatchFacts},
 *         catalogSize, understood, activityId, liveMode: 'live'|'sample'|'off' }
 * The page shows ONE package at a time (best first, "show me another match" for the next), in full.
 * The page then calls /api/ai-search/flights and /api/ai-search/hotels with the intent, in parallel.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextResponse } from 'next/server'
import { loadCatalog, matchesDestination, scorePackages } from '@/lib/planner/catalog'
import { clientIp, logPlannerActivity } from '@/lib/planner/records'
import { isRateLimited } from '@/lib/spamGuard'
import { parseTrip, sanitizeIntent } from '@/lib/travelSearch/intent'
import { liveSearchMode } from '@/lib/travelSearch/serpapi'
import { loadPackageDetails, matchFacts } from '@/lib/travelSearch/packageDetail'
import type { TripIntent } from '@/lib/travelSearch/types'
import { diversify, sanitisePrefs, toLite, understoodLine } from '../../tailored-travel/_lib/plannerServer'

const PACKAGE_LIMIT = 6

function packagePrefs(intent: TripIntent) {
  const travellers = Math.max(1, intent.adults)
  return sanitisePrefs({
    destinations: intent.packageDestinations,
    nights: intent.nights,
    budgetPerPerson: intent.budgetTotal ? Math.round(intent.budgetTotal / (travellers + intent.children * 0.5)) : null,
    month: Number(intent.departDate.slice(5, 7)) || null,
    stars: intent.hotelStars.filter((s) => s >= 3),
    occasion: intent.occasion,
    mustHaves: intent.hotelWishes,
    adults: intent.adults,
  })
}

export async function POST(req: Request) {
  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  const ip = clientIp(req)
  const prompt = String(body?.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 500)
  const refining = !!body?.intent && typeof body.intent === 'object'

  if (body?.honeypot && String(body.honeypot).trim()) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  if (!refining && prompt.length < 3) return NextResponse.json({ error: 'Tell us where you want to go — for example “Delhi to Bali in March for 5 nights”.' }, { status: 400 })
  if (isRateLimited(`ai-search:${ip}`, refining ? 60 : 20, 10 * 60_000)) {
    return NextResponse.json({ error: 'You are searching very fast — please wait a minute and try again.' }, { status: 429 })
  }

  try {
    const { packages } = await loadCatalog()
    const sold = Array.from(new Set(packages.map((p) => p.destination).filter(Boolean)))
    const isSold = (name: string) => packages.some((p) => matchesDestination(p, name))

    let intent: TripIntent
    let aiParsed = false
    if (refining) {
      intent = sanitizeIntent(body.intent, isSold)
    } else {
      const ipCity = (() => {
        try {
          return decodeURIComponent(req.headers.get('x-vercel-ip-city') || '')
        } catch {
          return ''
        }
      })()
      const parsed = await parseTrip(prompt, sold, { isSold, ipCity })
      intent = parsed.intent
      aiParsed = parsed.aiParsed
    }

    const prefs = packagePrefs(intent)
    // Only ONE package is shown at a time, so what they explicitly asked for ("private pool villa", "honeymoon")
    // must decide the winner — the shared planner score only takes 3 points off for a missing wish.
    const scored = scorePackages(packages, prefs)
      .map((p) => {
        const f = matchFacts(p, intent)
        const hits = f.wishes.filter((w) => w.hit).length
        const adj = p.score + hits * 5 - (f.wishes.length - hits) * 6 + (f.occasionHit === true ? 3 : f.occasionHit === false ? -3 : 0)
        return { ...p, adj }
      })
      // Sort on the uncapped score so two "100%" trips still rank by fit (exact nights beat cheaper)
      .sort((a, b) => b.adj - a.adj || Math.abs(a.nights - intent.nights) - Math.abs(b.nights - intent.nights) || a.pricePerPerson - b.pricePerPerson)
      .map(({ adj, ...p }) => ({ ...p, score: Math.max(1, Math.min(100, adj)) }))
    const picked = prefs.destinations?.length ? scored.slice(0, PACKAGE_LIMIT) : diversify(scored, PACKAGE_LIMIT)
    const results = picked.map((p) => toLite(p))
    const details = await loadPackageDetails(picked)
    const facts = Object.fromEntries(picked.map((p) => [p.id, matchFacts(p, intent, details[p.id]?.stayType)]))
    const understood = understoodLine(prefs)

    const activityId = await logPlannerActivity({
      type: 'ai_search',
      summary: prompt || `Edited: ${intent.origin?.iata || '?'} → ${intent.destination?.name || '?'} · ${intent.departDate}`,
      details: { prompt: prompt || intent.prompt, intent, aiParsed, refined: refining },
      matches: results.map((r) => ({ id: r.id, name: r.name, score: r.score })),
      sessionId: body?.sessionId ? String(body.sessionId).slice(0, 80) : null,
      ip,
      userAgent: req.headers.get('user-agent') || null,
    })

    return NextResponse.json({ intent, packages: results, details, facts, catalogSize: packages.length, understood, activityId, liveMode: liveSearchMode() })
  } catch (err) {
    console.error('[ai-search/plan] failed:', (err as Error)?.message)
    return NextResponse.json({ error: 'We could not search right now. Please try again in a moment.' }, { status: 500 })
  }
}
