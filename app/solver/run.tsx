'use client'

import { useRef, useState } from 'react'
import { CircleArrowRight, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { EngineSpec } from '@/lib/solver/engines'
import type { GAStats } from '@/lib/solver/ga'
import { useSolverWorker } from './useSolverWorker'
import { Variants } from './variants'
import { GridActions, RecordsTray } from '@/components/gridActions'
import { EndScreen } from '@/components/endScreen'
import { readBest } from '@/lib/profile'
import { parseMoves } from '@/lib/replay'

export interface SolverGrid { canva: number[][]; url: string; seed: string }

const HISTORY = 1500 // reports kept for the charts

// One line over the generations
function Chart({ points, max, label }: { points: [number, number][], max: number, label: string }) {
  const W = 300, H = 60, PAD = 6
  const last = Math.max(1, points[points.length - 1]?.[0] ?? 1)
  const path = points.map(([g, v]) => `${PAD + (g / last) * (W - 2 * PAD)},${PAD + (1 - v / max) * (H - 2 * PAD)}`).join(' ')
  const end = points[points.length - 1]
  return (
    <div>
      <div className="flex justify-between text-xs text-muted-foreground"><span>{label}</span><span>{end ? `${end[1]} · gen ${end[0]}` : 'waiting'}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-16 text-foreground" role="img" aria-label={label}>
        <polyline points={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

export function Run({ board, grid, variants, setVariants, picked, setPicked }: {
  board: React.ReactNode
  grid: SolverGrid | null
  variants: EngineSpec[]
  setVariants: (v: EngineSpec[]) => void
  picked: string[]
  setPicked: (ids: string[]) => void
}) {
  const variant = variants.find(v => v.id === picked[0]) ?? variants[0]
  const [seconds, setSeconds] = useState(0)
  const [running, setRunning] = useState(false)
  const [stats, setStats] = useState<GAStats | null>(null)
  const [history, setHistory] = useState<GAStats[]>([])
  const posted = useRef(Infinity) // moves of the last solution sent to the relays
  const { start, stop } = useSolverWorker()

  const halt = () => { stop(); setRunning(false) }
  const go = () => {
    if (!grid) return
    posted.current = Infinity
    setStats(null); setHistory([])
    setRunning(true)
    start({ canva: grid.canva, kind: variant.kind, options: variant.options, seconds: seconds > 0 ? seconds : undefined }, m => {
      const s = m.stats
      // A new best solution goes to the-bot's profile (never for the benchmark grids, they are not real games)
      if (s.won && s.moves < posted.current && !grid.seed.startsWith('bench-')) {
        posted.current = s.moves
        import('@/lib/nostr').then(n => n.publishBotScore(grid.url, s.solution))
      }
      setStats(s)
      setHistory(h => [...h.slice(-(HISTORY - 1)), s])
      if (m.type === 'finished') setRunning(false)
    })
  }

  const real = !!grid && !grid.seed.startsWith('bench-') // benchmark grids are not real games: no records, no leaderboard
  const total = grid ? grid.canva.length * grid.canva[0].length : 0
  const solved = real && !!stats?.won && !running
  const status = running ? (stats?.won ? 'improving' : 'searching') : stats?.won ? 'solved' : stats ? 'stopped' : 'idle'

  return (
    <div className="flex flex-col gap-2">
      {/* Solved: the game's end screen takes the place of the grid */}
      {solved
        ? <EndScreen className="" visible solver score={stats!.moves} highscore={readBest(grid!.url)} url={grid!.url} restart={halt} initialCanva={grid!.canva} times={undefined} moves={parseMoves(stats!.solution) ?? []} />
        : board && <div className="flex flex-col p-4 bg-background rounded-lg">{board}</div>}

      {/* The one bar of this screen: play / replay the grid, start the solver; records -> leaderboard below */}
      <div className="flex gap-2">
        {real && <GridActions url={grid.url} hide={['ranking', 'solver']} replay={solved ? { query: grid.url, moves: parseMoves(stats!.solution) ?? [], times: undefined } : undefined} />}
        {running
          ? <Button className="h-auto min-h-12 grow justify-between px-4 text-xl font-bold" onClick={halt}>Stop <Square /></Button>
          : <Button className="h-auto min-h-12 grow justify-between px-4 text-xl font-bold" disabled={!grid} onClick={go}>{stats ? 'Restart solver' : 'Start solver'} <CircleArrowRight /></Button>}
      </div>
      {real && <RecordsTray url={grid.url} />}
      {!grid && <p className="text-sm text-muted-foreground">Pick a grid above.</p>}

      <div className="grid grid-cols-4 gap-2">
        {[
          ['generation', stats?.generation ?? 0],
          ['tiles left', stats ? stats.tiles : total],
          ['moves', stats ? stats.moves : 0],
          ['status', status],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col leading-none p-3 bg-background rounded-lg">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className="text-xl font-bold">{value}</span>
          </div>
        ))}
      </div>

      {variant.kind !== 'exact' && (
        <div className="flex flex-col gap-2 p-4 bg-background rounded-lg">
          <Chart label="Tiles left, best attempt" max={total || 1} points={history.filter(s => !s.won).map(s => [s.generation, s.tiles])} />
          <Chart label="Moves, shortest solution" max={history.find(s => s.won)?.moves ?? 1} points={history.filter(s => s.won).map(s => [s.generation, s.moves])} />
          {stats && <p className="text-xs text-muted-foreground">{variant.kind === 'beam' ? `round ${stats.pass}, layer ${stats.stage}` : `pass ${stats.pass}, stage ${stats.stage}`}</p>}
        </div>
      )}

      {stats?.bound !== undefined && !stats.won && (
        <p className="p-4 bg-background rounded-lg text-sm">Too big to finish: every solution needs at least {stats.bound} moves.</p>
      )}

      {stats && stats.solution && (
        <p className="p-4 bg-background rounded-lg break-all font-mono text-sm">
          <span className="block text-xs text-muted-foreground font-sans">
            {variant.kind === 'exact' ? `Optimum, ${stats.moves} moves` : stats.won ? `Solution, ${stats.moves} moves` : `Best so far, ${stats.moves} moves`}
          </span>
          {stats.solution}
        </p>
      )}

      <details className="p-4 bg-background rounded-lg">
        <summary className="cursor-pointer text-xl font-bold rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Options · {variant.label}</summary>
        <div className="flex flex-col gap-2 pt-2">
          <Variants variants={variants} setVariants={setVariants} mode="one" picked={picked} setPicked={setPicked} locked={running} />
          <label className="text-xs text-muted-foreground">Time limit in seconds (0: until stopped)
            <input type="number" min={0} step={5} value={seconds} disabled={running} onChange={e => setSeconds(Math.max(0, Number(e.target.value)))} className="w-full p-2 rounded-md border bg-background text-foreground disabled:opacity-60" />
          </label>
        </div>
      </details>
    </div>
  )
}
