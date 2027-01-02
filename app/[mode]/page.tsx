'use client'

import { useMachine } from '@xstate/react';
import { MotionConfig } from 'motion/react';
import switchMachine from "@/lib/switchMachine"
import { useEffect, useMemo, useRef, useState } from 'react'
import { EndScreen } from "@/components/endScreen";
import { Score } from "@/components/score";
import { Grid } from "@/components/grid";
import { useSearchParams, useParams, useRouter } from 'next/navigation'
import { matrixFromParams, growMs } from "@/lib/matrixHelpers"
import { useToast } from "@/hooks/useToast";
import { useControls } from '@/hooks/useControls';
import { readAttempts, readBest, saveHighscore, startAttempt } from "@/lib/profile";
import { getRandomString } from "@/lib/utils";
import { CommunityMessage } from '@/components/communityMessage';
import { GestureGuard } from '@/components/gestureGuard';
import { loadSettings } from '@/lib/communityStorage';
import { rankOf } from '@/lib/highscores';
import type { Direction } from '@/lib/switchMachine';

export default function Page() {
  const router = useRouter()
  const { toast } = useToast()
  const { mode } = useParams<{ mode: string }>()
  const searchParams = useSearchParams()
  const s : string = searchParams.get('s') || '', 
    cs: string = searchParams.get('cs') || '',
    c: string = searchParams.get('c') || '',
    t: string = searchParams.get('t') || ''
    // , fh: string = searchParams.get('fh') || ''

  // Get canva from params
  const { validParams, error, input } = useMemo(() => matrixFromParams({ s, cs, c, t }), [s, cs, c, t])

  // Redirect if params are wrong
  useEffect(() => {
    if (!validParams) {
      toast({
        title: "Wrong url",
        description: `That grid link is not valid (${error}). Taking you back to the start.`,
        duration: 2500
      })
      setTimeout(()=> {router.push("/")}, 2500)
    }
  }, [validParams, toast, error, router]);
  
  const [snapshot, send] = useMachine(switchMachine, { input: input });
  

  const url = snapshot.context.url
  const [localHighscore, setLocalHighscore] = useState<number | null>(null)
  useEffect(() => { setLocalHighscore(readBest(url)) }, [url])

  // Time challenge clock: starts at the first move attempt, ms are sent with every move and tick
  const timer = snapshot.context.timerMode
  const startRef = useRef<number | null>(null)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const clock = () => startRef.current === null ? 0 : Math.round(performance.now() - startRef.current)
  const resetClock = () => { startRef.current = null; setRunning(false); setElapsed(0) }
  const play = (direction: Direction) => {
    if (timer && startRef.current === null) { startRef.current = performance.now(); setRunning(true) }
    send({ type: "input_move", params: { direction, at: timer ? clock() : undefined } })
  }
  const restart = () => { resetClock(); send({ type: 'restart_game', params: { input: null } }) }

  // Time challenge: a game ends won (Game_End) or lost (Game_Over). Records are compared by rank, see rankOf.
  const lost = snapshot.value === "Game_Over"
  const ended = snapshot.value === "Game_End" || lost
  const rank = rankOf(!lost, snapshot.context.score, snapshot.context.minArea)

  // A try starts at the first accepted move, so reloading instead of restarting counts too.
  // Declared before the record effect: a grid solved in one move must be counted first.
  const counted = useRef(false)
  const [attempts, setAttempts] = useState<number | undefined>(0) // shown under the grid
  // the count of this device first, then with the tries made on the other ones (again when coming back to the app)
  useEffect(() => {
    let stale = false
    const refresh = () => {
      setAttempts(readAttempts(url))
      import('@/lib/nostr').then(n => n.pullTries(url)).then(found => { if (found && !stale) setAttempts(readAttempts(url)) })
    }
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => { stale = true; document.removeEventListener('visibilitychange', onVisible) }
  }, [url])
  useEffect(() => {
    if (snapshot.context.score === 0) { counted.current = false; return }
    if (counted.current) return
    counted.current = true
    setAttempts(startAttempt(url))
    import('@/lib/nostr').then(n => n.scheduleTries())
  }, [snapshot.context.score, url])

  // `prior` is the best before this game, for the end screen; `saved` keeps the effect to one run per game
  const [prior, setPrior] = useState<number | null>(null)
  const [record, setRecord] = useState<{ canPost: boolean; posted: boolean }>({ canPost: false, posted: false }) // a note can be left with a new record
  const saved = useRef(false)
  useEffect(() => {
    if (!ended) { saved.current = false; setRecord({ canPost: false, posted: false }); return }
    if (saved.current) return
    saved.current = true
    const best = readBest(url)
    setPrior(best)
    if (best === null || best > rank) {
      const { inputList: inputs, times, endAt } = snapshot.context
      const end = lost ? endAt : undefined
      const count = readAttempts(url) // this try included
      saveHighscore(url, rank, timer ? { inputs, times, end } : inputs, undefined, undefined, count)
      setLocalHighscore(rank) // the score bar shows the new best
      // Only a new record is published (the event is replaceable: a worse score would overwrite the best)
      const { nickname } = loadSettings()
      if (nickname) import('@/lib/nostr').then(n => {
        n.publishPendingTries(url) // the counters first: another device must not see the record without them
        n.publishScore(url, { nickname, inputs, ...(timer ? { times, end } : {}), ...(count ? { tries: count } : {}) })
      })
      setRecord({ canPost: !!nickname, posted: false })
    }
  }, [ended, rank, url, lost, timer, snapshot.context])

  // The note goes out with the record, which is published again (same grid, same moves, plus the note)
  const postMessage = (message: string) =>
    import('@/lib/nostr').then(n => { if (n.postMessage(url, message)) setRecord({ canPost: true, posted: true }) })

  // Growth does not wait for a move: tell the machine what time it is
  useEffect(() => {
    if (!timer || !running || ended) return
    const id = setInterval(() => {
      const at = clock()
      setElapsed(at)
      send({ type: 'tick', params: { at } })
    }, 250)
    return () => clearInterval(id)
  }, [timer, running, ended, send])
  

  // Add random string to useEffect to avoid hydration errrors
  const [randomString, setRandomString] = useState("");
  useEffect(()=>{
    setRandomString(getRandomString());
    resetClock()
    send({ type: "restart_game", params: { input } })
  },[input, send])
  
  const gestureHandlers = useControls({
    "SwipeUp": () => play("up"),
    "SwipeRight": () => play("right"),
    "SwipeDown": () => play("down"),
    "SwipeLeft": () => play("left"),
    "ArrowUp": () => play("up"),
    "ArrowRight": () => play("right"),
    "ArrowDown": () => play("down"),
    "ArrowLeft": () => play("left"),
    "Space": restart,
  });
  

  // Time challenge countdown, drawn on the side of the grid that gets the next line (see the grow_canva action)
  const interval = growMs(snapshot.context.canva)
  const remaining = Math.min(interval, Math.max(0, interval - (elapsed - snapshot.context.clockBase)))
  const growSide = snapshot.context.grown % 2 === 0 ? 'top' as const : 'right' as const
  const growth = timer ? { side: growSide, progress: 1 - remaining / interval, seconds: Math.ceil(remaining / 1000) } : null

  const randomUrl = mode === "r" ? `/r?s=${randomString}&cs=${cs || "6x8"}` : null
  const title = `${snapshot.context.timerMode ? "Time challenge" : mode === "g" ? "Daily" : mode === "r" ? "Random" : "Shared"} grid ${cs || "6x8"}${s ? ` · ${s}` : ""}`
  // Score bar shows the best as moves, or as the smallest area reached if it was a lost game
  const highscoreLabel = localHighscore === null ? null : localHighscore < 1000 ? localHighscore : `${Math.floor(localHighscore / 1000)} tiles`

  return (
    <MotionConfig reducedMotion="user">
    <GestureGuard />
    <main className="grow flex flex-col items-stretch justify-stretch h-full w-full space-y-2">
      {/* swipes work from the board and the score bar */}
      <div className="grow flex flex-col space-y-2" {...gestureHandlers}>
        {!ended && (
          <div className="grow flex flex-col p-4 bg-background rounded-lg">
            <h2 className="text-sm font-bold text-muted-foreground">{title}</h2>
            <CommunityMessage url={url} />
            <Grid
              className={""}
              canva={snapshot.context.canva}
              canvaIndexes={snapshot.context.canvaIndexes}
              cursor={snapshot.context.cursor}
              lastMove={snapshot.context.inputList.at(-1) ?? null}
              moveId={snapshot.context.score}
              growth={growth}
            />
            {growth && <span className="sr-only">The grid grows at the {growth.side} in {growth.seconds} seconds.</span>}
          </div>
        )}
        <span role="status" className="sr-only">
          {ended ? (lost ? `The grid outgrew you after ${snapshot.context.score} moves.` : `Solved in ${snapshot.context.score} moves.`) : ""}
        </span>
        <EndScreen
          className={"grow"}
          visible={ended}
          lost={lost}
          area={snapshot.context.minArea}
          url={snapshot.context.url}
          restart={restart}
          randomUrl={randomUrl}
          score={snapshot.context.score}
          highscore={prior}
          initialCanva={snapshot.context.initialCanva}
          moves={snapshot.context.inputList}
          times={timer ? snapshot.context.times : undefined}
          canPostMessage={record.canPost}
          messagePosted={record.posted}
          onMessage={postMessage}
        />
        {!ended && <Score
          className={""}
          restart={restart}
          score={snapshot.context.score}
          tries={attempts}
          highscore={highscoreLabel}
          url={url}
        />}
      </div>
    </main>
    </MotionConfig>
  );
}
