import { cn } from '@/lib/cn';

interface StruckTimeProps {
    /** The timetable time, e.g. "16:26". */
    scheduled: string;
    /** The expected time when live data moves it to another minute; the timetable time is struck through beside it. */
    expected: string | null;
    isCanceled?: boolean;
    /** The struck-through time under the expected one, not beside it. */
    isStacked?: boolean;
    className?: string;
    /** Colour of the live time: the expected one, or the timetable time while live data keeps it; `text-foreground` unless given. */
    tone?: string;
}

/** A timetable time, struck through with the expected time beside it once live data moves it, as on the departure board. */
export const StruckTime = ({ scheduled, expected, isCanceled = false, isStacked = false, className, tone }: StruckTimeProps) => {
    if (!expected) return <span className={cn("tabular-nums", isCanceled && "line-through", className, tone)}>{scheduled}</span>;
    return (
        <span className={cn("inline-flex tabular-nums", isStacked ? "flex-col-reverse items-end" : "items-baseline gap-1.5", className)}>
            <span className="line-through text-label-3">{scheduled}</span>
            <span className={cn("font-medium text-foreground", tone)}>{expected}</span>
        </span>
    );
};
