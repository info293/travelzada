import type { Metadata } from 'next'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import AiSearch from '@/components/ai-search/AiSearch'

export const metadata: Metadata = {
  title: 'AI Travel Search — flights, hotels & holiday packages in one search | Travelzada',
  description:
    'Type your trip in plain words — “Delhi to Bali in March, 5 nights, pool villa” — and see live flights, hotels and matching Travelzada holiday packages together. A real travel expert books it for you.',
  alternates: { canonical: '/ai-search' },
}

export default function AiSearchPage() {
  return (
    <main className="relative flex min-h-screen flex-col overflow-x-hidden bg-gray-50 pt-16 md:pt-[67px]">
      <Header />
      <AiSearch />
      <Footer />
    </main>
  )
}
