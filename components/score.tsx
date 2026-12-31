import { cn } from "@/lib/utils"
import { RotateCcw, MoveHorizontal, Repeat, type LucideIcon } from "lucide-react";
import { m } from "motion/react"
import { Action, GridActions, RecordsTray } from "@/components/gridActions";

// A count of the game in progress: icon, small caption, number
function Stat({ label, Icon, value, children }: { label: string; Icon?: LucideIcon; value: number | string; children?: React.ReactNode }) {
    return (
        <div className="flex min-h-12 items-center justify-center gap-3 px-3 py-2 bg-background rounded-lg">
            {Icon && <Icon aria-hidden className="shrink-0" />}
            <span className="flex flex-col leading-none">
                <span className="text-xs text-muted-foreground">{label}</span>
                <m.span key={value} initial={value ? { y: 6, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }} className="text-xl font-bold">{value}</m.span>
            </span>
            {children}
        </div>
    )
}

// While playing: row 1 is the game in progress (moves, tries, restart), row 2 what surrounds the grid (records, solver).
// Hidden once the game ends: the end screen is the bar then.
export function Score({
    className,
    score,
    tries,
    highscore,
    url,
    restart,
    growIn = null as number | null,
    ...props
}) {
    return (
        <div className={cn("grid grid-cols-[minmax(min-content,1fr)_1fr_minmax(min-content,1fr)] gap-2 w-full", className)} {...props}>
            {/* the countdown of a timed game takes the place of the icon: the cell is a third of the column */}
            <Stat label="moves" Icon={growIn === null ? MoveHorizontal : undefined} value={score}>
                {growIn !== null && (
                    <span className="flex flex-col leading-none whitespace-nowrap">
                        <span className="text-xs text-muted-foreground">grows in</span>
                        <span className="text-xl font-bold">{growIn}s</span>
                    </span>
                )}
            </Stat>
            <Stat label="tries" Icon={Repeat} value={tries ?? '?'} />
            <span role="status" className="sr-only">{score} moves</span>
            <div className="flex">
                <Action label="Restart grid" Icon={RotateCcw} onClick={restart} wide />
            </div>
            <RecordsTray url={url} mine={highscore} className="col-span-2" />
            <div className="flex">
                <GridActions url={url} hide={['play', 'ranking']} wide />
            </div>
        </div>
    )
}
