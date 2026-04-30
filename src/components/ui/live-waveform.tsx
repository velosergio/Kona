import * as React from "react"
import { cn } from "@/lib/utils"

export interface LiveWaveformProps extends React.HTMLAttributes<HTMLDivElement> {
  active?: boolean
  bars?: number
  amplitude?: number
}

export function LiveWaveform({
  active = true,
  bars = 24,
  amplitude = 1,
  className,
  ...props
}: LiveWaveformProps) {
  const items = React.useMemo(() => Array.from({ length: bars }, (_, i) => i), [bars])

  return (
    <div
      className={cn("flex h-10 w-full items-center justify-center gap-[3px]", className)}
      aria-hidden="true"
      {...props}
    >
      {items.map((i) => {
        const seed = (Math.sin(i * 1.13) + 1) / 2
        const baseHeight = 18 + seed * 22 * amplitude
        const delay = (i % 6) * 0.08
        return (
          <span
            key={i}
            className={cn(
              "block w-[3px] rounded-full bg-primary transition-all",
              active ? "animate-[wave_1s_ease-in-out_infinite]" : "opacity-30",
            )}
            style={{
              height: `${active ? baseHeight : 6}px`,
              animationDelay: `${delay}s`,
            }}
          />
        )
      })}
      <style>{`
        @keyframes wave {
          0%, 100% { transform: scaleY(0.4); }
          50% { transform: scaleY(1); }
        }
      `}</style>
    </div>
  )
}
