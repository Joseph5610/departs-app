import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/cn';
import { TIMELINE_GLIDE } from '@/config/ui';


/**
 * The vehicle on the timeline's rail: on a stop's dot while it stands there, with a slow ripple, or on the rail just
 * above the next stop while it travels, with a wake behind it. `layoutId` makes it glide between the two places.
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
                    animate={{ scale: [1, 2.6], opacity: [0, 0.3, 0] }}
                    exit={{ opacity: 0, transition: { duration: 0.2 } }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'easeOut', times: [0, 0.25, 1], delay: 0.4 }}
                />
            ) : (
                <motion.span
                    key="wake"
                    className="absolute bottom-1/2 left-1/2 h-5 w-1 -translate-x-1/2 rounded-full bg-linear-to-b from-transparent to-white"
                    style={{ originY: 1 }}
                    initial={{ scaleY: 0, opacity: 0 }}
                    animate={{ scaleY: [0.5, 1, 0.5], opacity: [0.3, 0.7, 0.3] }}
                    exit={{ scaleY: 0, opacity: 0, transition: { duration: 0.2 } }}
                    transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                />
            )}
        </AnimatePresence>
        <span className="absolute inset-0 rounded-full bg-white ring-3 ring-(--line) inset-ring inset-ring-black/40" />
    </motion.div>
);
