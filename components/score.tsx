import { cn } from "@/lib/utils"
import { RotateCcw, MoveHorizontal, Dices } from "lucide-react";
import { m } from "motion/react"
import { Action, GridActions, RecordsTray } from "@/components/gridActions";

// While playing: row 1 reads (moves, records), row 2 acts (restart, new grid, solver). Hidden once the game ends: the end screen is the bar then.
export function Score({
    className,
    score,
    highscore,
    url,
    restart,
    randomUrl,
    growIn = null as number | null,
    ...props
}) {
    return (
        <div className={cn("flex flex-col gap-2 w-full", className)} {...props}>
            <div className="flex gap-2">
                <div className="shrink-0 flex items-center p-3 bg-background rounded-lg">
                    <MoveHorizontal aria-hidden />
                    <span className="ml-3 flex flex-col leading-none">
                        <span className="text-xs text-muted-foreground">moves</span>
                        <m.span key={score} initial={score ? { y: 6, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }} className="text-xl font-bold" aria-hidden>{score}</m.span>
                    </span>
                    <span role="status" className="sr-only">{score} moves</span>
                    {growIn !== null && (
                        <span className="ml-3 flex flex-col leading-none">
                            <span className="text-xs text-muted-foreground">grows in</span>
                            <span className="text-xl font-bold">{growIn}s</span>
                        </span>
                    )}
                </div>
                <RecordsTray url={url} mine={highscore} className="grow" />
            </div>
            <div className="flex gap-2">
                <GridActions url={url} hide={['play', 'ranking']} wide>
                    <Action label="Restart grid" Icon={RotateCcw} onClick={restart} wide />
                    {randomUrl && <Action href={randomUrl} label="New random grid" Icon={Dices} wide />}
                </GridActions>
            </div>
        </div>
    )
}
