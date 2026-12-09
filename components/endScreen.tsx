import { useState } from "react"
import type { Direction } from "@/lib/switchMachine"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MAX_MESSAGE } from "@/lib/scoreEvent"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Share2, CircleArrowRight, Dices } from "lucide-react"
import { useToast } from "@/hooks/useToast"
import { m } from "motion/react"
import { getMatrixString } from "@/lib/matrixHelpers"
import { ScopedLeaderboard } from "@/components/leaderboard"
import { Action, GridActions } from "@/components/gridActions"

export function EndScreen({
    className,
    visible,
    score,
    highscore: bestRank,
    url,
    restart,
    initialCanva,
    solver = false,
    moves = [] as Direction[],
    times,
    lost = false,
    randomUrl = null as string | null,
    area = 0,
    canPostMessage = false,
    messagePosted = false,
    onMessage = undefined as ((message: string) => void) | undefined,
    ...props
}) {
    // The stored best is a rank: >= 1000 is a lost game, so there is no winning score to compare with
    const highscore = bestRank !== null && bestRank < 1000 ? bestRank : null
    const { toast } = useToast()
    const [message, setMessage] = useState("")
    const copyToClipboard = (options? : undefined | 'withCanva') => {
        let clipboardContent: string = ''
        if(lost){
            clipboardContent = `🌱 This switch time challenge outgrew me after ${score} moves, down to ${area} tiles.\nTry yourself !\nhttps://switch.essenlive.xyz/g${url}`
        }
        else if(options === 'withCanva'){
            clipboardContent = `🎊 I solved this switch grid in ${highscore !== null && highscore < score ? highscore : score} moves. \n${getMatrixString(initialCanva)}\nTry yourself !\nhttps://switch.essenlive.xyz/g${url}`

        }
        else{
            clipboardContent = `🎊 I solved this switch grid in ${highscore !== null && highscore < score ? highscore : score} moves.\nTry yourself !\nhttps://switch.essenlive.xyz/g${url}`
        }
        navigator.clipboard.writeText(clipboardContent)

        toast({
            title: "Copied to clipboard",
            description: "You can now share your score with your friends",
            duration: 5000
    })}


    const best = highscore === null ? score : Math.min(score, highscore)
    const headline = solver ? (bestRank !== null && bestRank < 1000 && score < bestRank ? `${bestRank - score} fewer than your best.` : "Can you beat it?") : lost ? `You got it down to ${area} tiles.` : highscore === null
        ? "First score on the board."
        : score < highscore ? `New best, ${highscore - score} fewer than before.`
        : score === highscore ? "You matched your best."
        : `Best is ${highscore}. ${score - highscore} to beat.`

    // No exit animation: an absolutely positioned leaver used to sit on top of the grid coming back
    return (
        visible && (
        <m.div 
            key="endScreen"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className={cn("flex flex-col gap-2", className)} {...props}>

            <div className="flex flex-col p-4 bg-background rounded-lg gap-3">
                <div>
                    <p className="text-sm text-muted-foreground">{lost ? "outgrown after" : solver ? "solved by the solver in" : "solved in"}</p>
                    <p className="text-6xl font-extrabold leading-none tracking-tight">
                        {score} <span className="text-2xl font-bold text-muted-foreground">moves</span>
                    </p>
                </div>
                <p className="text-xl">{headline}</p>
                {canPostMessage && onMessage && (messagePosted ? (
                    <p className="text-sm text-muted-foreground">Your message is on the leaderboard of your community.</p>
                ) : (
                    <form className="flex flex-col gap-2" onSubmit={e => { e.preventDefault(); onMessage(message) }}>
                        <Label htmlFor="record-message">New record: leave a message for your community</Label>
                        <div className="flex gap-2">
                            <Input id="record-message" value={message} maxLength={MAX_MESSAGE} autoComplete="off" placeholder={`Optional, ${MAX_MESSAGE} characters`} onChange={e => setMessage(e.target.value)} />
                            <Button type="submit" disabled={!message.trim()} aria-label={`Post, ${message.length} of ${MAX_MESSAGE} characters`}>
                                Post <span className="text-xs font-normal opacity-70 tabular-nums" aria-hidden>{message.length}/{MAX_MESSAGE}</span>
                            </Button>
                        </div>
                    </form>
                ))}
                {!solver && <div className="flex gap-2">
                    <Button className="text-base grow" onClick={() => copyToClipboard()}>
                        <Share2 /> Share {best === score ? "result" : "best"}
                    </Button>
                </div>}
            </div>

            <ScopedLeaderboard url={url} />

            {/* The solver page has its own bar under this card */}
            {!solver && (
                <div className="flex gap-2">
                    <Button className="h-14 grow justify-between text-xl font-bold" onClick={restart}>
                        Play again
                        <CircleArrowRight />
                    </Button>
                    <GridActions url={url} hide={['play']} replay={{ query: url, moves, times }}>
                        {randomUrl && <Action href={randomUrl} label="New random grid" Icon={Dices} />}
                    </GridActions>
                </div>
            )}
        </m.div>)
    )
}
