'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { getDailyString } from '@/lib/utils'

// Client side on purpose: a server redirect cannot work offline, and the local date is what counts for the daily grid anyway.
export default function Daily() {
  const router = useRouter()
  useEffect(() => { router.replace(`/g?s=${getDailyString()}&cs=6x8`) }, [router])
  return <p role="status" className="p-4">Loading today&apos;s grid…</p>
}
