import { Toggle as TogglePrimitive } from "@base-ui/react/toggle"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/cn"

/** An on/off control on a field fill that turns solid mint while pressed: by `aria-pressed`, as a menu trigger sets `data-pressed` whenever its menu is open. */
const toggleVariants = cva(
  "hit-target inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 bg-field type-control tabular-nums text-muted-foreground outline-none transition-colors select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground disabled:cursor-default disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      size: {
        /** A filter chip with a label. */
        chip: "h-control-sm rounded-full pr-2.75 pl-2.25",
        /** A square icon filter, as tall as a line badge. */
        icon: "size-6 rounded-badge",
        /** A labelled filter as tall as a line badge, for a strip of them. */
        badge: "h-6 rounded-badge px-2",
        /** A tile of a grid, its icon over its label, tinted rather than solid while pressed. */
        tile: "h-16 w-full flex-col items-start justify-between rounded-nested bg-fill p-2.5 text-left aria-pressed:bg-primary/22 aria-pressed:text-foreground aria-pressed:[&_svg]:text-tint-mint",
      },
    },
    defaultVariants: {
      size: "chip",
    },
  }
)

function Toggle({
  className,
  size,
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(toggleVariants({ size }), className)}
      {...props}
    />
  )
}

export { Toggle }
