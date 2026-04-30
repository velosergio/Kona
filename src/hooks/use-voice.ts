import { useCallback, useEffect, useRef, useState } from "react"
import type { ParsedIntent } from "@/lib/voice/intent-parser"
import { VoiceEngine, type VoiceState } from "@/lib/voice/voice-engine"

export interface UseVoiceOptions {
  onIntent?: (intent: ParsedIntent) => void
}

export interface UseVoiceReturn {
  state: VoiceState
  partial: string
  lastIntent: ParsedIntent | null
  error: string | null
  start: () => Promise<void>
  stop: () => Promise<void>
  toggle: () => Promise<void>
}

export function useVoice(opts: UseVoiceOptions = {}): UseVoiceReturn {
  const engineRef = useRef<VoiceEngine | null>(null)
  const onIntentRef = useRef<UseVoiceOptions["onIntent"]>(opts.onIntent)
  const [state, setState] = useState<VoiceState>("uninitialized")
  const [partial, setPartial] = useState("")
  const [lastIntent, setLastIntent] = useState<ParsedIntent | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    onIntentRef.current = opts.onIntent
  }, [opts.onIntent])

  useEffect(() => {
    const engine = new VoiceEngine({
      onStateChange: setState,
      onPartial: setPartial,
      onIntent: (i) => {
        setLastIntent(i)
        onIntentRef.current?.(i)
      },
      onError: setError,
    })
    engineRef.current = engine
    engine.init().catch((e) => setError(String(e)))
    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [])

  const start = useCallback(async () => {
    setError(null)
    setPartial("")
    await engineRef.current?.start()
  }, [])

  const stop = useCallback(async () => {
    await engineRef.current?.stop()
  }, [])

  const toggle = useCallback(async () => {
    setError(null)
    await engineRef.current?.toggle()
  }, [])

  return { state, partial, lastIntent, error, start, stop, toggle }
}
