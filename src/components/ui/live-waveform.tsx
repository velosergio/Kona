import * as React from "react"
import { cn } from "@/lib/utils"

export interface LiveWaveformProps extends React.HTMLAttributes<HTMLDivElement> {
  active?: boolean
  processing?: boolean
  level?: number
  barWidth?: number
  barGap?: number
  barRadius?: number
  barColor?: string
  height?: number
  sensitivity?: number
  smoothingTimeConstant?: number
  fftSize?: number
  historySize?: number
  updateRate?: number
  mode?: "scrolling" | "static"
}

export function LiveWaveform({
  active = false,
  processing = false,
  level = 0,
  barWidth = 3,
  barGap = 1,
  barRadius = 1.5,
  barColor = "currentColor",
  height = 64,
  sensitivity = 1,
  smoothingTimeConstant = 0.8,
  fftSize = 256,
  historySize = 60,
  updateRate = 30,
  mode = "static",
  className,
  ...props
}: LiveWaveformProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null)
  const wrapperRef = React.useRef<HTMLDivElement | null>(null)
  const rafRef = React.useRef<number | null>(null)
  const lastTickRef = React.useRef(0)
  const phaseRef = React.useRef(0)
  const historyRef = React.useRef<number[]>([])

  const safeLevel = Math.max(0, Math.min(1, level))

  React.useEffect(() => {
    const canvas = canvasRef.current
    const wrapper = wrapperRef.current
    if (!canvas || !wrapper) return

    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1
    const rect = wrapper.getBoundingClientRect()
    const width = Math.max(1, Math.floor(rect.width))
    const h = Math.max(24, Math.floor(height))
    canvas.width = Math.floor(width * dpr)
    canvas.height = Math.floor(h * dpr)
    canvas.style.width = `${width}px`
    canvas.style.height = `${h}px`

    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const bars = Math.max(8, Math.floor(width / (barWidth + barGap)))
    const centerY = h / 2
    const minBarHeight = 4
    const maxBarHeight = h - 6

    const drawBar = (x: number, barH: number) => {
      const barY = centerY - barH / 2
      const radius = Math.min(barRadius, barH / 2, barWidth / 2)
      ctx.beginPath()
      ctx.moveTo(x + radius, barY)
      ctx.lineTo(x + barWidth - radius, barY)
      ctx.quadraticCurveTo(x + barWidth, barY, x + barWidth, barY + radius)
      ctx.lineTo(x + barWidth, barY + barH - radius)
      ctx.quadraticCurveTo(x + barWidth, barY + barH, x + barWidth - radius, barY + barH)
      ctx.lineTo(x + radius, barY + barH)
      ctx.quadraticCurveTo(x, barY + barH, x, barY + barH - radius)
      ctx.lineTo(x, barY + radius)
      ctx.quadraticCurveTo(x, barY, x + radius, barY)
      ctx.closePath()
      ctx.fill()
    }

    const animate = (ts: number) => {
      rafRef.current = requestAnimationFrame(animate)
      if (ts - lastTickRef.current < updateRate) return
      lastTickRef.current = ts

      ctx.clearRect(0, 0, width, h)

      const shouldAnimate = active || processing
      const idleOpacity = active ? 0.6 : processing ? 0.45 : 0.25
      const extraEnergy = active ? safeLevel * sensitivity : processing ? 0.25 : 0
      const waveEnergy = Math.max(0.05, extraEnergy)
      ctx.globalAlpha = shouldAnimate ? 1 : idleOpacity
      ctx.fillStyle = barColor

      phaseRef.current += 0.12
      if (mode === "scrolling") {
        const head = minBarHeight + waveEnergy * (maxBarHeight - minBarHeight)
        historyRef.current.unshift(head)
        if (historyRef.current.length > historySize) {
          historyRef.current = historyRef.current.slice(0, historySize)
        }
      }

      for (let i = 0; i < bars; i++) {
        const x = i * (barWidth + barGap)
        let barH: number
        if (mode === "scrolling") {
          const v = historyRef.current[i] ?? minBarHeight
          barH = v
        } else {
          const phase = phaseRef.current + i * 0.35
          const sinA = (Math.sin(phase) + 1) / 2
          const sinB = (Math.sin(phase * 0.61 + 1.7) + 1) / 2
          const dynamic = (sinA * 0.65 + sinB * 0.35) * waveEnergy
          barH = minBarHeight + dynamic * (maxBarHeight - minBarHeight)
        }
        drawBar(x, barH)
      }
    }

    rafRef.current = requestAnimationFrame(animate)
    return () => {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current)
      }
      rafRef.current = null
    }
  }, [
    active,
    processing,
    safeLevel,
    barWidth,
    barGap,
    barRadius,
    barColor,
    height,
    sensitivity,
    historySize,
    updateRate,
    mode,
  ])

  return (
    <div
      ref={wrapperRef}
      className={cn("relative h-10 w-full overflow-hidden", className)}
      aria-hidden="true"
      {...props}
    >
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  )
}
