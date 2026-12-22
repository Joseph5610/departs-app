import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/cn"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-surface border border-transparent px-2 py-0.5 type-meta whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        /** Status chips on a detail hero card, such as the delay and live-data age. */
        hero: "h-6 px-2.5 rounded-full type-pill border-transparent bg-card",
        /** A fact on a card that does nothing when tapped: a validity, a count, a payment method. */
        info: "h-7 gap-1.5 px-2.75 rounded-full border-transparent bg-fill type-note tabular-nums text-muted-foreground",
        /** A small tag in a line of text or beside a name: a track, a network, a plate. */
        tag: "h-4.5 shrink-0 px-1.5 rounded-badge border-transparent bg-fill type-note tabular-nums text-muted-foreground",
        /** How many items a heading stands for. */
        count: "h-5 px-2 rounded-full border-transparent bg-fill type-badge tabular-nums tracking-normal text-muted-foreground",
        /** How many items need attention, such as current incidents: on a row or the corner of an icon. */
        alert: "h-4.5 min-w-4.5 px-1 rounded-full border-transparent bg-destructive type-badge tabular-nums tracking-normal text-destructive-foreground",
        /** Beta marker next to a product or city name. */
        beta: "h-4 px-1.5 rounded-badge border-transparent bg-tint-amber/15 type-badge text-tint-amber",
        /** A quiet tag, such as a line's mode or a stop's zone. */
        label: "border-transparent bg-fill type-group text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "label",
    },
  }
)

function Badge({
  className,
  variant = "label",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge }
