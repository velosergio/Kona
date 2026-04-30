import { Loader2, Mic, MicOff } from "lucide-react"
import * as React from "react"
import { cn } from "@/lib/utils"

export type VoiceButtonState = "idle" | "listening" | "thinking" | "disabled"

export interface VoiceButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  state?: VoiceButtonState
  size?: "sm" | "md" | "lg"
}

const sizeMap = {
  sm: "h-14 w-14",
  md: "h-20 w-20",
  lg: "h-28 w-28",
}

const iconSizeMap = {
  sm: "h-5 w-5",
  md: "h-7 w-7",
  lg: "h-10 w-10",
}

export const VoiceButton = React.forwardRef<HTMLButtonElement, VoiceButtonProps>(
  ({ className, state = "idle", size = "lg", disabled, ...props }, ref) => {
    const isDisabled = disabled || state === "disabled"
    const isListening = state === "listening"
    const isThinking = state === "thinking"

    return (
      <button
        ref={ref}
        type="button"
        disabled={isDisabled}
        className={cn(
          "relative inline-flex items-center justify-center rounded-full transition-all duration-300",
          "border-2 border-primary/30 bg-gradient-to-br from-primary/15 to-primary/5",
          "shadow-[0_8px_30px_rgba(125,184,40,0.15)] hover:shadow-[0_10px_40px_rgba(125,184,40,0.3)]",
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          "active:scale-95",
          sizeMap[size],
          isListening && "border-primary bg-gradient-to-br from-primary/30 to-primary/10 scale-105",
          className,
        )}
        aria-pressed={isListening}
        aria-label="Comando de voz"
        {...props}
      >
        {isListening && (
          <>
            <span className="absolute inset-0 rounded-full border-2 border-primary/60 animate-ping" />
            <span className="absolute inset-2 rounded-full border border-primary/40 animate-pulse" />
          </>
        )}
        <span className="relative z-10 flex items-center justify-center text-primary">
          {isThinking ? (
            <Loader2 className={cn(iconSizeMap[size], "animate-spin")} />
          ) : isListening ? (
            <Mic className={iconSizeMap[size]} />
          ) : isDisabled ? (
            <MicOff className={iconSizeMap[size]} />
          ) : (
            <Mic className={iconSizeMap[size]} />
          )}
        </span>
      </button>
    )
  },
)
VoiceButton.displayName = "VoiceButton"
