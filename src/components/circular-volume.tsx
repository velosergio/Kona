import { useCallback, useEffect, useRef, useState } from "react"
import { clamp, cn, snapTo } from "@/lib/utils"

export interface CircularVolumeProps {
  value: number
  onChange?: (value: number) => void
  onCommit?: (value: number) => void
  size?: number
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  label?: string
  className?: string
}

const START_ANGLE = -210
const END_ANGLE = 30
const ARC_SPAN = END_ANGLE - START_ANGLE

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

function describeArc(cx: number, cy: number, r: number, start: number, end: number) {
  const s = polarToCartesian(cx, cy, r, end)
  const e = polarToCartesian(cx, cy, r, start)
  const largeArcFlag = end - start <= 180 ? "0" : "1"
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${e.x} ${e.y}`
}

export function CircularVolume({
  value,
  onChange,
  onCommit,
  size = 280,
  min = 0,
  max = 100,
  step = 25,
  disabled = false,
  label = "Potencia",
  className,
}: CircularVolumeProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [dragging, setDragging] = useState(false)
  const [internal, setInternal] = useState(value)

  useEffect(() => {
    if (!dragging) setInternal(value)
  }, [value, dragging])

  const cx = size / 2
  const cy = size / 2
  const stroke = Math.max(14, size * 0.07)
  const radius = (size - stroke) / 2 - 6

  const range = max - min
  const ratio = clamp((internal - min) / range, 0, 1)
  const valueAngle = START_ANGLE + ratio * ARC_SPAN

  const knob = polarToCartesian(cx, cy, radius, valueAngle)

  const angleFromPoint = useCallback((clientX: number, clientY: number): number => {
    const svg = svgRef.current
    if (!svg) return START_ANGLE
    const rect = svg.getBoundingClientRect()
    const x = clientX - rect.left - rect.width / 2
    const y = clientY - rect.top - rect.height / 2
    let deg = (Math.atan2(y, x) * 180) / Math.PI
    if (deg < START_ANGLE) deg += 360
    if (deg > END_ANGLE) deg -= 360
    return clamp(deg, START_ANGLE, END_ANGLE)
  }, [])

  const updateFromAngle = useCallback(
    (deg: number) => {
      const r = (deg - START_ANGLE) / ARC_SPAN
      const raw = min + r * range
      const snapped = clamp(snapTo(raw, step), min, max)
      setInternal(snapped)
      onChange?.(snapped)
      return snapped
    },
    [min, max, range, step, onChange],
  )

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disabled) return
    e.preventDefault()
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    setDragging(true)
    const deg = angleFromPoint(e.clientX, e.clientY)
    updateFromAngle(deg)
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || disabled) return
    const deg = angleFromPoint(e.clientX, e.clientY)
    updateFromAngle(deg)
  }

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return
    setDragging(false)
    ;(e.target as Element).releasePointerCapture?.(e.pointerId)
    onCommit?.(internal)
  }

  const ticks = Array.from({ length: 5 }, (_, i) => i * step)

  return (
    <div className={cn("flex flex-col items-center select-none", className)}>
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={internal}
        aria-disabled={disabled}
        className="outline-none"
      >
        <svg
          ref={svgRef}
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          aria-hidden="true"
          className={cn("touch-none", disabled && "opacity-50")}
        >
          <path
            d={describeArc(cx, cy, radius, START_ANGLE, END_ANGLE)}
            fill="none"
            stroke="var(--muted)"
            strokeWidth={stroke}
            strokeLinecap="round"
          />
          <path
            d={describeArc(cx, cy, radius, START_ANGLE, valueAngle)}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={stroke}
            strokeLinecap="round"
            style={{ transition: dragging ? "none" : "stroke-dasharray 200ms ease" }}
          />
          {ticks.map((t) => {
            const r = clamp((t - min) / range, 0, 1)
            const a = START_ANGLE + r * ARC_SPAN
            const outer = polarToCartesian(cx, cy, radius - stroke / 2 - 4, a)
            const inner = polarToCartesian(cx, cy, radius - stroke / 2 - 14, a)
            return (
              <line
                key={t}
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke="var(--background)"
                strokeWidth={2}
              />
            )
          })}
          <circle
            cx={knob.x}
            cy={knob.y}
            r={stroke / 1.6}
            fill="var(--background)"
            stroke="var(--primary)"
            strokeWidth={4}
          />
          <text
            x={cx}
            y={cy - 4}
            textAnchor="middle"
            fontSize={size * 0.22}
            fontWeight={700}
            fill="var(--foreground)"
          >
            {Math.round(internal)}
          </text>
          <text
            x={cx}
            y={cy + size * 0.13}
            textAnchor="middle"
            fontSize={size * 0.06}
            fill="var(--muted-foreground)"
            letterSpacing={2}
            fontWeight={500}
          >
            {label.toUpperCase()}
          </text>
        </svg>
      </div>
      <div className="mt-2 flex w-full max-w-xs justify-between text-[10px] uppercase tracking-widest text-muted-foreground">
        {ticks.map((t) => (
          <span key={t}>{t}%</span>
        ))}
      </div>
    </div>
  )
}
