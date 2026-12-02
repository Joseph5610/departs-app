import { Separator as SeparatorPrimitive } from "@base-ui/react/separator"

import { cn } from "@/lib/cn"

function Separator({
  className,
  orientation = "horizontal",
  variant = "default",
  ...props
}: SeparatorPrimitive.Props & { variant?: "default" | "hairline" }) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      className={cn(
        "shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch",
        variant === "hairline" && "bg-sep data-horizontal:h-[0.5px]",
        className
      )}
      {...props}
    />
  )
}

export { Separator }
