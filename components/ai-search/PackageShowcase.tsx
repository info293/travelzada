'use client'

/** The one matched package, in full: photo, route, highlights, day-by-day journey, stay, inclusions, reviews, FAQs. */
import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { BedDouble, Car, Check, ChevronDown, ExternalLink, MapPin, Moon, Quote, ShieldCheck, Sparkles, Star, Utensils, X } from 'lucide-react'
import type { PackageDetail } from '@/lib/travelSearch/types'

const DAY_ICONS: Array<[RegExp, string]> = [
  [/\b(depart\w*|fly home|fly back|drop.?off|goodbye|farewell)\b/i, '🛫'],
  [/\b(arriv\w*|airport|welcome|check.?in)\b/i, '✈️'],
  [/\b(snorkel\w*|scuba|div(e|ing))\b/i, '🤿'],
  [/\b(atv|quad|raft\w*|zip.?lin\w*|paraglid\w*|adventure)\b/i, '🏍️'],
  [/\b(boat|cruise|ferry|speedboat|yacht|catamaran)\b/i, '🚤'],
  [/\b(shikara|houseboat|lake)\b/i, '🛶'],
  [/\b(snow|gulmarg|ski|skiing|gondola|glacier)\b/i, '❄️'],
  [/\b(beach\w*|island\w*|gili|coast\w*)\b/i, '🏝️'],
  [/\b(temples?|monastery|mosque|church|shrine)\b/i, '🛕'],
  [/\b(spa|massage|wellness|flower bath)\b/i, '💆'],
  [/\b(trek\w*|hik\w*|ridge|valley)\b/i, '🥾'],
  [/\b(safari|wildlife|elephants?|zoo)\b/i, '🐘'],
  [/\b(dinner|candle\w*|cooking|food|market)\b/i, '🍷'],
  [/\b(sunset|sunrise)\b/i, '🌅'],
  [/\b(waterfalls?|gardens?|park|nature|rice)\b/i, '🌿'],
  [/\b(city|tour|sightseeing|old town|palace|fort)\b/i, '🗺️'],
  [/\b(leisure|free day|relax\w*|at your own)\b/i, '😌'],
]
/** The day's title decides first; the description only if the title says nothing we recognise */
const dayIcon = (title: string, description = '') =>
  DAY_ICONS.find(([re]) => re.test(title))?.[1] || DAY_ICONS.find(([re]) => re.test(description.slice(0, 160)))?.[1] || '📍'

export const SHOWCASE_SECTIONS = [
  { id: 'journey', label: 'Journey' },
  { id: 'stay', label: 'Stay' },
  { id: 'included', label: 'Included' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'faqs', label: 'FAQs' },
]

export default function PackageShowcase({ pkg, travellers }: { pkg: PackageDetail; travellers: number }) {
  const reduce = useReducedMotion()
  const [img, setImg] = useState(0)
  const [overviewOpen, setOverviewOpen] = useState(false)
  const [openDays, setOpenDays] = useState<Record<number, boolean>>({ 0: true })
  const avgRating = pkg.reviews.filter((r) => r.rating).length ? pkg.reviews.reduce((s, r) => s + (r.rating || 0), 0) / pkg.reviews.filter((r) => r.rating).length : null
  const fadeUp = reduce ? {} : { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' }, transition: { duration: 0.45 } }
  const sections = SHOWCASE_SECTIONS.filter((s) => (s.id === 'reviews' ? pkg.reviews.length : s.id === 'faqs' ? pkg.faqs.length : true))

  return (
    <div className="space-y-6">
      {/* Photo */}
      <div className="overflow-hidden rounded-3xl bg-gray-900 shadow-xl">
        <div className="relative aspect-[16/10] sm:aspect-[16/8]">
          {pkg.images[img] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pkg.images[img]} alt={pkg.imageAlt} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-6xl">🏝️</div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6">
            <div className="flex flex-wrap gap-2">
              <Pill icon={<Moon className="h-3.5 w-3.5" />}>{pkg.nights}N / {pkg.days}D</Pill>
              {pkg.stars > 0 && <Pill icon={<Star className="h-3.5 w-3.5 fill-current" />}>{pkg.stars}-Star{pkg.stayType ? ` ${pkg.stayType}` : ''}</Pill>}
              {pkg.mealPlan && <Pill icon={<Utensils className="h-3.5 w-3.5" />}>{pkg.mealPlan}</Pill>}
              {pkg.transfer && <Pill icon={<Car className="h-3.5 w-3.5" />}>{pkg.transfer} transfers</Pill>}
            </div>
          </div>
        </div>
        {pkg.images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto bg-gray-900 p-2">
            {pkg.images.map((u, i) => (
              <button key={u} type="button" onClick={() => setImg(i)} className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg ring-2 ${i === img ? 'ring-[#D4AF37]' : 'ring-transparent opacity-70 hover:opacity-100'}`} aria-label={`Photo ${i + 1}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Route */}
      {pkg.stops.length > 0 && (
        <motion.div {...fadeUp} className="rounded-3xl border border-gray-200 bg-white p-4 sm:p-5">
          <p className="mb-3 text-xs font-bold uppercase tracking-widest text-gray-400">Your route</p>
          <ol className="flex flex-wrap items-center gap-y-3">
            {pkg.stops.map((s, i) => (
              <li key={`${s.place}-${i}`} className="flex items-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-bordeaux-50 px-3 py-1.5 text-sm font-semibold text-bordeaux-800">
                  <MapPin className="h-3.5 w-3.5" /> {s.place}
                  {s.nights ? <span className="rounded-full bg-white px-1.5 text-xs text-bordeaux-600">{s.nights}N</span> : null}
                </span>
                {i < pkg.stops.length - 1 && <span className="mx-1.5 text-gray-300">┄┄›</span>}
              </li>
            ))}
          </ol>
        </motion.div>
      )}

      {/* Overview */}
      {pkg.overview && (
        <motion.div {...fadeUp} className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6">
          <h3 className="font-display text-2xl font-bold text-gray-900">About this trip</h3>
          <p className={`mt-2 whitespace-pre-line leading-relaxed text-gray-700 ${overviewOpen ? '' : 'line-clamp-4'}`}>{pkg.overview}</p>
          {pkg.overview.length > 320 && (
            <button type="button" onClick={() => setOverviewOpen((o) => !o)} className="mt-1 text-sm font-semibold text-bordeaux-700 hover:underline">
              {overviewOpen ? 'Show less' : 'Read more'}
            </button>
          )}
        </motion.div>
      )}

      {/* Highlights */}
      {pkg.highlights.length > 0 && (
        <motion.div {...fadeUp}>
          <SectionTitle emoji="🔓" title="Trip unlocks" sub={`${pkg.highlights.length} experiences waiting for you`} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {pkg.highlights.map((h, i) => (
              <motion.div
                key={h}
                initial={reduce ? false : { opacity: 0, scale: 0.94 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: (i % 4) * 0.07 }}
                className="flex items-start gap-3 rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#FFFBEF] to-white p-3.5"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#D4AF37]/20 text-[#8a6d12]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium leading-snug text-gray-800">{h}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Section tabs */}
      <nav className="sticky top-16 z-20 -mx-1 flex gap-1.5 overflow-x-auto rounded-2xl bg-gray-50/95 p-1 backdrop-blur sm:top-24">
        {sections.map((s) => (
          <a key={s.id} href={`#pkg-${s.id}`} className="shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold text-gray-600 hover:bg-white hover:text-bordeaux-700">
            {s.label}
          </a>
        ))}
      </nav>

      {/* Journey */}
      <section id="pkg-journey" className="scroll-mt-40">
        <SectionTitle emoji="🗺️" title="Your journey, day by day" sub={`${pkg.itinerary.length} days · tap a day to see everything`} />
        <ol className="relative space-y-3 before:absolute before:bottom-6 before:left-[22px] before:top-6 before:w-0.5 before:bg-gradient-to-b before:from-bordeaux-300 before:via-[#D4AF37]/60 before:to-bordeaux-300">
          {pkg.itinerary.map((d, i) => {
            const open = !!openDays[i]
            return (
              <motion.li key={i} {...(reduce ? {} : { initial: { opacity: 0, x: -14 }, whileInView: { opacity: 1, x: 0 }, viewport: { once: true, margin: '-40px' } })} className="relative flex gap-3">
                <span className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-bordeaux-600 to-bordeaux-800 text-lg shadow-md">{dayIcon(d.title, d.description)}</span>
                <div className="min-w-0 flex-1 rounded-2xl border border-gray-200 bg-white">
                  <button type="button" onClick={() => setOpenDays((o) => ({ ...o, [i]: !o[i] }))} className="flex w-full items-start justify-between gap-3 p-4 text-left" aria-expanded={open}>
                    <span className="min-w-0">
                      <span className="text-[11px] font-bold uppercase tracking-widest text-bordeaux-600">Day {d.day}</span>
                      <span className="mt-0.5 block font-semibold leading-snug text-gray-900">{d.title || `Day ${d.day}`}</span>
                    </span>
                    <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                  </button>
                  {open && (d.description || d.activities.length > 0) && (
                    <div className="border-t border-gray-100 px-4 pb-4 pt-3">
                      {d.description && <p className="whitespace-pre-line text-sm leading-relaxed text-gray-700">{d.description}</p>}
                      {d.activities.length > 0 && (
                        <ul className="mt-3 flex flex-wrap gap-1.5">
                          {d.activities.map((a) => (
                            <li key={a} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                              <Check className="h-3 w-3" strokeWidth={3} /> {a}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </motion.li>
            )
          })}
        </ol>
        {pkg.itinerary.length > 2 && (
          <button
            type="button"
            onClick={() => setOpenDays(Object.keys(openDays).length >= pkg.itinerary.length ? {} : Object.fromEntries(pkg.itinerary.map((_, i) => [i, true])))}
            className="ml-14 mt-3 text-sm font-semibold text-bordeaux-700 hover:underline"
          >
            {Object.keys(openDays).length >= pkg.itinerary.length ? 'Close all days' : 'Open all days'}
          </button>
        )}
      </section>

      {/* Stay */}
      <motion.section {...fadeUp} id="pkg-stay" className="scroll-mt-40 rounded-3xl border border-gray-200 bg-white p-5 sm:p-6">
        <SectionTitle emoji="🛏️" title="Where you’ll stay" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Fact icon={<Star className="h-4 w-4" />} label="Hotels" value={pkg.starLabel || (pkg.stars ? `${pkg.stars}-Star` : 'Handpicked')} />
          <Fact icon={<BedDouble className="h-4 w-4" />} label="Stay type" value={pkg.stayType || 'Hotel'} />
          <Fact icon={<Utensils className="h-4 w-4" />} label="Meals" value={pkg.mealPlan || 'As per plan'} />
          <Fact icon={<Car className="h-4 w-4" />} label="Transfers" value={pkg.transfer || 'Included'} />
        </div>
        {pkg.stops.some((s) => s.nights) && (
          <ul className="mt-4 divide-y divide-gray-100 rounded-2xl border border-gray-100">
            {pkg.stops.map((s, i) => (
              <li key={i} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="flex items-center gap-2 font-medium text-gray-800"><MapPin className="h-4 w-4 text-bordeaux-500" /> {s.place}</span>
                <span className="text-gray-500">{s.nights ? `${s.nights} night${s.nights > 1 ? 's' : ''}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
        {pkg.hotelNotes.length > 0 && (
          <ul className="mt-4 space-y-1.5 text-sm text-gray-700">
            {pkg.hotelNotes.map((h) => (
              <li key={h} className="flex gap-2"><span className="text-bordeaux-500">•</span> {h}</li>
            ))}
          </ul>
        )}
      </motion.section>

      {/* Included */}
      <motion.section {...fadeUp} id="pkg-included" className="scroll-mt-40 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50/50 p-5">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-emerald-900"><Check className="h-5 w-5" /> What’s included</h3>
          <ul className="space-y-2 text-sm text-gray-800">
            {pkg.inclusions.map((x) => (
              <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" strokeWidth={3} /> {x}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl border border-gray-200 bg-white p-5">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-gray-900"><X className="h-5 w-5 text-gray-400" /> Not included</h3>
          <ul className="space-y-2 text-sm text-gray-600">
            {pkg.exclusions.map((x) => (
              <li key={x} className="flex gap-2"><X className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" /> {x}</li>
            ))}
          </ul>
        </div>
      </motion.section>

      {/* Reviews */}
      {pkg.reviews.length > 0 && (
        <motion.section {...fadeUp} id="pkg-reviews" className="scroll-mt-40">
          <SectionTitle emoji="💬" title="Travellers love it" sub={avgRating ? `${avgRating.toFixed(1)} ★ average from ${pkg.reviews.length} reviews` : `${pkg.reviews.length} reviews`} />
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {pkg.reviews.map((r, i) => (
              <figure key={i} className="w-[85%] shrink-0 snap-start rounded-3xl border border-gray-200 bg-white p-5 sm:w-[340px]">
                <div className="flex items-center justify-between">
                  <span className="flex text-[#D4AF37]">{Array.from({ length: 5 }).map((_, k) => <Star key={k} className={`h-4 w-4 ${k < Math.round(r.rating || 5) ? 'fill-current' : 'opacity-30'}`} />)}</span>
                  <Quote className="h-5 w-5 text-bordeaux-200" />
                </div>
                <blockquote className="mt-3 line-clamp-6 text-sm leading-relaxed text-gray-700">{r.content}</blockquote>
                <figcaption className="mt-3 text-sm font-semibold text-gray-900">
                  {r.name || 'Traveller'}
                  {r.date && <span className="ml-1 font-normal text-gray-400">· {r.date}</span>}
                </figcaption>
              </figure>
            ))}
          </div>
        </motion.section>
      )}

      {/* Why book */}
      {pkg.whyBook.length > 0 && (
        <motion.section {...fadeUp} className="rounded-3xl bg-gradient-to-br from-[#2A0910] to-bordeaux-800 p-5 text-white sm:p-6">
          <h3 className="flex items-center gap-2 font-display text-2xl font-bold"><ShieldCheck className="h-6 w-6 text-[#D4AF37]" /> Why book this with Travelzada</h3>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {pkg.whyBook.map((w) => (
              <div key={w.label} className="rounded-2xl bg-white/10 p-4">
                <p className="font-semibold">{w.label}</p>
                {w.description && <p className="mt-1 text-sm text-white/75">{w.description}</p>}
              </div>
            ))}
          </div>
        </motion.section>
      )}

      {/* FAQs + policies */}
      {(pkg.faqs.length > 0 || pkg.policies.cancellation.length > 0) && (
        <motion.section {...fadeUp} id="pkg-faqs" className="scroll-mt-40">
          <SectionTitle emoji="❓" title="Good to know" />
          <div className="space-y-2">
            {pkg.faqs.map((f) => (
              <details key={f.question} className="group rounded-2xl border border-gray-200 bg-white">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 font-semibold text-gray-900">
                  {f.question}
                  <ChevronDown className="h-5 w-5 shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
                </summary>
                <p className="whitespace-pre-line px-4 pb-4 text-sm leading-relaxed text-gray-700">{f.answer}</p>
              </details>
            ))}
            {(['booking', 'payment', 'cancellation'] as const).map((k) =>
              pkg.policies[k].length ? (
                <details key={k} className="group rounded-2xl border border-gray-200 bg-white">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 font-semibold capitalize text-gray-900">
                    {k} policy
                    <ChevronDown className="h-5 w-5 shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
                  </summary>
                  <ul className="list-disc space-y-1 px-8 pb-4 text-sm text-gray-700">{pkg.policies[k].map((x) => <li key={x}>{x}</li>)}</ul>
                </details>
              ) : null,
            )}
          </div>
        </motion.section>
      )}

      <a href={pkg.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-bordeaux-700 hover:underline">
        Open the full package page <ExternalLink className="h-4 w-4" />
      </a>
      <p className="text-xs text-gray-400">Package code {pkg.code} · prices are per person for {travellers > 2 ? 'a group' : 'two sharing'} and confirmed by your expert.</p>
    </div>
  )
}

function Pill({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold text-white backdrop-blur">{icon} {children}</span>
}

function SectionTitle({ emoji, title, sub }: { emoji: string; title: string; sub?: string }) {
  return (
    <div className="mb-3">
      <h3 className="flex items-center gap-2 font-display text-2xl font-bold text-gray-900">
        <span aria-hidden="true">{emoji}</span> {title}
      </h3>
      {sub && <p className="text-sm text-gray-500">{sub}</p>}
    </div>
  )
}

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-gray-50 p-3">
      <p className="flex items-center gap-1.5 text-xs text-gray-500"><span className="text-bordeaux-600">{icon}</span> {label}</p>
      <p className="mt-0.5 text-sm font-semibold text-gray-900">{value}</p>
    </div>
  )
}
