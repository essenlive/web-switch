'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Grid } from '@/components/grid'
import { Button } from '@/components/ui/button'
import { matrixFromParams } from '@/lib/matrixHelpers'
import { BENCH_GRIDS, benchGrid } from '@/lib/solver/benchGrids'
import { Benchmark } from './benchmark'
import { Run } from './run'
import { defaultSettings, loadSettings, saveSettings, type SolverSettings } from '@/lib/solver/presets'

const field = 'w-full p-2 rounded-md border bg-background text-foreground'

// The explanation (/solver alone) is loaded only when asked for
const Learn = dynamic(() => import('./learn'), { loading: () => <p className="p-4">Loading…</p> })

function SolverTool() {
  const params = useSearchParams()
  const router = useRouter()
  // Engine presets and ticked engines, kept in localStorage: read after mount (no storage on the server)
  const [settings, setSettings] = useState(defaultSettings)
  const [loaded, setLoaded] = useState(false)
  // ?e=<engine id> opens the tool with that engine chosen (the explanation links here)
  const asked = params.get('e')
  useEffect(() => {
    const saved = loadSettings()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSettings(asked && saved.variants.some(v => v.id === asked) ? { ...saved, runPick: [asked] } : saved)
    setLoaded(true)
  }, [asked])
  useEffect(() => { if (loaded) saveSettings(settings) }, [loaded, settings])
  const { variants, runPick, benchPick } = settings
  const set = <K extends keyof SolverSettings>(key: K) => (value: SolverSettings[K]) => setSettings(s => ({ ...s, [key]: value }))
  const setVariants = set('variants'), setRunPick = set('runPick'), setBenchPick = set('benchPick')

  const seed = params.get('s') || ''
  const { validParams, error, input } = useMemo(() => matrixFromParams({
    s: seed, cs: params.get('cs') || '', c: params.get('c') || '', t: '',
  }), [params, seed])
  const hasGrid = params.toString() !== ''
  const benchId = BENCH_GRIDS.find(g => seed === `bench-${g}`)

  const [customSeed, setCustomSeed] = useState(benchId ? '' : seed)
  const [customSize, setCustomSize] = useState(params.get('cs') || '6x8')
  const open = (query: string) => router.replace(`/solver${query}`, { scroll: false })

  const grid = hasGrid && validParams ? { canva: input.canva, url: input.url, seed } : null
  const indexes = useMemo(() => ({
    rows: input.canva.map((_, i) => i), columns: input.canva[0].map((_, i) => i),
  }), [input.canva])

  return (
    <div className="grow flex flex-col gap-2">
      <div className="flex flex-col gap-2 p-4 bg-background rounded-lg">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-muted-foreground">
            Solver{grid && ` · grid ${new URLSearchParams(input.url).get('cs')}${seed ? ` · ${seed}` : ''}`}
          </h2>
          <Link href="/solver" className="shrink-0 text-sm font-bold underline underline-offset-4">How it works</Link>
        </div>
        <details open={!grid}>
          <summary className="cursor-pointer text-sm font-bold rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Change grid</summary>
          <div className="flex flex-col gap-2 pt-2">
        <label className="text-xs text-muted-foreground">Benchmark grid
          <select value={benchId ?? (hasGrid ? 'custom' : '')} onChange={e => { if (e.target.value && e.target.value !== 'custom') open(benchGrid(e.target.value).query) }} className={field}>
            <option value="" disabled>Pick a grid</option>
            {BENCH_GRIDS.map(g => <option key={g} value={g}>{g}</option>)}
            <option value="custom" disabled>Other (below, or from the link)</option>
          </select>
        </label>
        <form className="flex items-end gap-2" onSubmit={e => { e.preventDefault(); if (customSeed) open(`?s=${encodeURIComponent(customSeed)}&cs=${customSize}`) }}>
          <label className="grow text-xs text-muted-foreground">Seed
            <input value={customSeed} onChange={e => setCustomSeed(e.target.value)} className={field} />
          </label>
          <label className="w-24 text-xs text-muted-foreground">Size
            <input value={customSize} onChange={e => setCustomSize(e.target.value)} placeholder="8x8" className={field} />
          </label>
          <Button type="submit" variant="secondary" disabled={!customSeed}>Use</Button>
        </form>
          </div>
        </details>
        {hasGrid && !validParams && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>

      <Run board={grid && <Grid canva={input.canva} canvaIndexes={indexes} cursor={{ x: 0, y: 0, value: 1 }} />} grid={grid} variants={variants} setVariants={setVariants} picked={runPick} setPicked={setRunPick} />

      {/* Stays mounted when closed, so a running benchmark survives */}
      <details className="p-4 bg-background rounded-lg">
        <summary className="cursor-pointer text-xl font-bold rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Benchmark</summary>
        <div className="pt-2"><Benchmark variants={variants} setVariants={setVariants} picked={benchPick} setPicked={setBenchPick} /></div>
      </details>
    </div>
  )
}

// With a grid in the link: the tool. Without: how the solvers work.
function SolverPage() {
  const params = useSearchParams()
  return params.toString() ? <SolverTool /> : <Learn />
}

export default function Page() {
  return <Suspense><SolverPage /></Suspense>
}
