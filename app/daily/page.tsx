'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { getDailyString } from '@/lib/utils'

// A client redirect: a route handler needs the server, and the daily grid must open offline too
export default function Daily() {
  const router = useRouter()
  useEffect(() => { router.replace(`/g?s=${getDailyString()}&cs=6x8`) }, [router])
  return null
}
