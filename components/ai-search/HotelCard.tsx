'use client'

import { BedDouble, Check, MapPin, MessageCircle, Star } from 'lucide-react'
import type { HotelOption } from '@/lib/travelSearch/types'
import { compactNum, inr } from './format'

export type HotelBadge = 'value' | 'rated' | 'cheapest'
const BADGE: Record<HotelBadge, { label: string; cls: string }> = {
  value: { label: 'Best value', cls: 'bg-bordeaux-600 text-white' },
  rated: { label: 'Top rated', cls: 'bg-amber-500 text-white' },
  cheapest: { label: 'Lowest price', cls: 'bg-emerald-600 text-white' },
}

export default function HotelCard({
  hotel,
  badges,
  nights,
  onBook,
  actionLabel,
  selected,
}: {
  hotel: HotelOption
  badges: HotelBadge[]
  nights: number
  onBook: (h: HotelOption) => void
  /** e.g. "Choose" when the card is used as a picker */
  actionLabel?: string
  selected?: boolean
}) {
  const total = hotel.totalPrice || hotel.pricePerNight * nights
  return (
    <article className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition-shadow hover:shadow-lg ${selected ? 'border-emerald-500 ring-2 ring-emerald-500/30' : 'border-gray-200'}`}>
      <div className="relative aspect-[16/10] overflow-hidden bg-gray-100">
        {hotel.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={hotel.image} alt={hotel.name} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-gray-300">
            <BedDouble className="h-10 w-10" />
          </div>
        )}
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
          {badges.map((b) => (
            <span key={b} className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold shadow ${BADGE[b].cls}`}>{BADGE[b].label}</span>
          ))}
        </div>
        {hotel.freeCancellation && <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white/95 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 shadow">Free cancellation</span>}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 font-semibold leading-snug text-gray-900">{hotel.name}</h3>
          {hotel.rating ? (
            <span className="shrink-0 rounded-lg bg-emerald-50 px-1.5 py-0.5 text-xs font-bold text-emerald-800" title={hotel.reviews ? `${hotel.reviews.toLocaleString('en-IN')} reviews` : undefined}>
              {hotel.rating.toFixed(1)}
              {hotel.reviews ? <span className="font-normal text-emerald-700"> ({compactNum(hotel.reviews)})</span> : null}
            </span>
          ) : null}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-500">
          {hotel.stars ? (
            <span className="inline-flex items-center gap-0.5 text-amber-500" aria-label={`${hotel.stars}-star`}>
              {Array.from({ length: hotel.stars }).map((_, i) => (
                <Star key={i} className="h-3 w-3 fill-current" />
              ))}
            </span>
          ) : null}
          {hotel.type && hotel.type !== 'hotel' && <span className="capitalize">{hotel.type}</span>}
          {hotel.locationRating ? <span>Location {hotel.locationRating.toFixed(1)}/5</span> : null}
        </div>
        {hotel.nearby[0] && (
          <p className="mt-1.5 flex items-start gap-1 text-xs text-gray-500">
            <MapPin className="mt-px h-3.5 w-3.5 shrink-0" /> <span className="line-clamp-1">{hotel.nearby[0]}</span>
          </p>
        )}
        {hotel.amenities.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1.5">
            {hotel.amenities.slice(0, 4).map((a) => (
              <li key={a} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-700">
                <Check className="h-3 w-3 text-gray-400" /> {a}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <div>
            <p className="text-lg font-bold text-gray-900">
              {inr(hotel.pricePerNight)} <span className="text-xs font-normal text-gray-500">/ night</span>
            </p>
            <p className="text-xs text-gray-500">{inr(total)} for {nights} night{nights === 1 ? '' : 's'}, incl. taxes</p>
          </div>
          <button type="button" onClick={() => onBook(hotel)} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-bordeaux-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-bordeaux-700">
            {actionLabel ? (selected ? '✓ Selected' : actionLabel) : <><MessageCircle className="h-4 w-4" /> Book</>}
          </button>
        </div>
      </div>
    </article>
  )
}
