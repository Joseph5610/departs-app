import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/cn';
import { TIMELINE_GLIDE, TIMELINE_PULSE } from '@/config/ui';


/**
 * The vehicle on the timeline's rail: on a stop's dot while it stands there, with a slow ripple, or on the rail just
 * above the next stop while it travels, with a light running ahead to that stop. `layoutId` makes it glide between the two places.
 */
export const TimelineVehicleMarker = ({ tripId, atStop }: { tripId: string; atStop: boolean }) => (
    <motion.div
        layoutId={`timeline-vehicle-${tripId}`}
        transition={TIMELINE_GLIDE}
        className={cn(
            "absolute z-20 size-3.5 -translate-y-1/2 -left-5.75",
            atStop ? "top-1/2" : "top-0"
        )}
    >
        <AnimatePresence>
            {atStop ? (
                <motion.span
                    key="ripple"
                    className="absolute inset-0 rounded-full bg-foreground"
                    initial={{ scale: 1, opacity: 0 }}
                    animate={{ scale: [1, 2.3], opacity: [0, 0.2, 0] }}
                    exit={{ opacity: 0, transition: { duration: 0.2 } }}
                    transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut', times: [0, 0.3, 1], delay: 0.4 }}
                />
            ) : (
                <motion.span
                    key="pulse"
                    className="absolute top-1/2 left-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-linear-to-b from-transparent via-foreground to-transparent"
                    initial={{ y: 0, opacity: 0 }}
                    animate={{ y: [0, 0, 20, 20], opacity: [0, 0.5, 0.5, 0] }}
                    exit={{ opacity: 0, transition: { duration: 0.2 } }}
                    transition={{ ...TIMELINE_PULSE, times: [0, 0.15, 0.65, 0.75] }}
                />
            )}
        </AnimatePresence>
        <span className="absolute inset-0 rounded-full bg-white ring-3 ring-(--line) inset-ring inset-ring-black/40" />
    </motion.div>
);
