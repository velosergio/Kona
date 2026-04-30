import { useCallback, useEffect, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { LiveWaveform } from "@/components/ui/live-waveform"
import { VoiceButton } from "@/components/ui/voice-button"
import { useEsp32 } from "@/hooks/use-esp32"
import { useVoice } from "@/hooks/use-voice"
import { cn } from "@/lib/utils"
import { isVoiceDebugEnabled } from "@/lib/voice/debug"
import type { ParsedIntent } from "@/lib/voice/intent-parser"

export function VoiceControl() {
  const debugEnabled = isVoiceDebugEnabled()
  const { status, setLevel, setPump, allOff, refreshStatus } = useEsp32()
  const [feedback, setFeedback] = useState<string>("")
  const [voiceLevel, setVoiceLevel] = useState(0)

  const handleIntent = useCallback(
    async (intent: ParsedIntent) => {
      if (intent.intent === "unknown") {
        setFeedback(`No entendi: "${intent.text}"`)
        return
      }
      const currentLevel = status?.level ?? 0
      switch (intent.intent) {
        case "all_off":
          setFeedback("Apagando todo")
          await allOff()
          break
        case "all_on":
          setFeedback("Encendiendo al 100%")
          await setLevel(100)
          break
        case "power_set":
          if (intent.params.level != null) {
            setFeedback(`Potencia ${intent.params.level}%`)
            await setLevel(intent.params.level)
          }
          break
        case "power_up":
          {
            const next = Math.min(100, currentLevel + (intent.params.delta ?? 25))
            setFeedback(`Subiendo a ${next}%`)
            await setLevel(next)
          }
          break
        case "power_down":
          {
            const next = Math.max(0, currentLevel + (intent.params.delta ?? -25))
            setFeedback(`Bajando a ${next}%`)
            await setLevel(next)
          }
          break
        case "pump_on":
          if (intent.params.pumpId != null) {
            setFeedback(`Encendiendo bomba ${intent.params.pumpId + 1}`)
            await setPump(intent.params.pumpId, true)
          }
          break
        case "pump_off":
          if (intent.params.pumpId != null) {
            setFeedback(`Apagando bomba ${intent.params.pumpId + 1}`)
            await setPump(intent.params.pumpId, false)
          }
          break
        case "status":
          setFeedback("Consultando estado")
          await refreshStatus()
          break
      }
    },
    [status, setLevel, setPump, allOff, refreshStatus],
  )

  const { state, partial, error, lastIntent, toggle } = useVoice({ onIntent: handleIntent })

  useEffect(() => {
    if (state !== "listening") {
      setVoiceLevel(0)
      return
    }
    if (!partial.trim()) {
      setVoiceLevel((prev) => Math.max(0, prev * 0.7))
      return
    }
    const boost = Math.min(1, 0.25 + Math.min(partial.trim().length / 24, 0.75))
    setVoiceLevel(boost)
    const t = setTimeout(() => {
      setVoiceLevel((prev) => Math.max(0, prev * 0.65))
    }, 140)
    return () => clearTimeout(t)
  }, [partial, state])

  useEffect(() => {
    if (!feedback) return
    const t = setTimeout(() => setFeedback(""), 3500)
    return () => clearTimeout(t)
  }, [feedback])

  const buttonState =
    state === "listening" ? "listening" : state === "thinking" ? "thinking" : "idle"

  return (
    <Card className="overflow-hidden">
      <CardContent className="flex flex-col items-center gap-4 p-6">
        <VoiceButton state={buttonState} onClick={() => toggle()} size="lg" />
        <LiveWaveform
          active={state === "listening"}
          processing={state === "thinking"}
          level={voiceLevel}
          height={40}
          mode="static"
          sensitivity={1.2}
          className="text-primary"
        />
        <div className="min-h-[2.25rem] text-center">
          <p
            className={cn(
              "text-sm font-medium transition-opacity",
              state === "listening"
                ? "text-primary"
                : feedback
                  ? "text-foreground"
                  : "text-muted-foreground",
            )}
          >
            {state === "listening"
              ? partial || "Escuchando..."
              : feedback || "Toca el microfono y habla"}
          </p>
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
        </div>

        {debugEnabled && (
          <div className="w-full rounded-md border border-primary/20 bg-primary/5 p-3 text-left text-xs text-foreground">
            <p className="font-semibold text-primary">Voice debug</p>
            <p>
              <span className="text-muted-foreground">state:</span> {state}
            </p>
            <p>
              <span className="text-muted-foreground">partial:</span> {partial || "-"}
            </p>
            <p>
              <span className="text-muted-foreground">intent:</span> {lastIntent?.intent ?? "-"}
            </p>
            <p>
              <span className="text-muted-foreground">raw:</span> {lastIntent?.raw ?? "-"}
            </p>
            <p>
              <span className="text-muted-foreground">text:</span> {lastIntent?.text ?? "-"}
            </p>
            <p>
              <span className="text-muted-foreground">params:</span>{" "}
              {lastIntent ? JSON.stringify(lastIntent.params) : "-"}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
