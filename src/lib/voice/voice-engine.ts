import { buildPhraseList, getActiveGrammar } from "./grammar"
import { type ParsedIntent, parseIntent } from "./intent-parser"
import { getVoskBackend, type VoskEvent } from "./vosk-backend"

export type VoiceState = "uninitialized" | "ready" | "listening" | "thinking" | "error"

export interface VoiceEngineEvents {
  onStateChange?: (s: VoiceState) => void
  onPartial?: (text: string) => void
  onIntent?: (i: ParsedIntent) => void
  onError?: (err: string) => void
}

export class VoiceEngine {
  private backend = getVoskBackend()
  private state: VoiceState = "uninitialized"
  private events: VoiceEngineEvents = {}
  private unsubscribe: Array<() => void> = []
  private listeningTimer: ReturnType<typeof setTimeout> | null = null
  private maxListenMs = 6000
  /** Solo true tras init nativo exitoso (modelo listo para start). */
  private initDone = false
  private initInFlight: Promise<void> | null = null
  private listenersBound = false
  private lastKnownIntentAt = 0

  constructor(events: VoiceEngineEvents = {}) {
    this.events = events
  }

  getState(): VoiceState {
    return this.state
  }

  setEvents(events: VoiceEngineEvents): void {
    this.events = { ...this.events, ...events }
  }

  private setState(s: VoiceState) {
    this.state = s
    this.events.onStateChange?.(s)
  }

  async init(): Promise<void> {
    if (this.initDone) return
    if (this.initInFlight) {
      await this.initInFlight
      return
    }

    this.initInFlight = this.performInit()
    try {
      await this.initInFlight
    } finally {
      this.initInFlight = null
    }
  }

  private async performInit(): Promise<void> {
    try {
      await this.backend.init()
      try {
        await this.backend.requestMicPermission()
      } catch {
        // se puede volver a pedir en el dispositivo
      }
      if (!this.listenersBound) {
        this.bindEvents()
        this.listenersBound = true
      }
      this.initDone = true
      this.setState("ready")
    } catch (e) {
      this.initDone = false
      this.setState("error")
      this.events.onError?.(`init: ${String(e)}`)
      throw e
    }
  }

  private bindEvents() {
    const onPartial = (e: VoskEvent) => {
      this.events.onPartial?.(e.text ?? "")
    }
    const onResult = (e: VoskEvent) => {
      const text = e.text ?? ""
      if (!text.trim()) return
      const parsed = parseIntent(text, 1)
      if (parsed.intent === "unknown") {
        // Vosk puede emitir un resultado final vacio/ruidoso justo despues del correcto.
        // Evita pisar un intent valido reciente con "unknown".
        const now = Date.now()
        if (now - this.lastKnownIntentAt < 1500) return
      } else {
        this.lastKnownIntentAt = Date.now()
      }
      this.events.onIntent?.(parsed)
      if (parsed.intent !== "unknown") {
        this.stop().catch(() => {})
      }
    }
    const onError = (e: VoskEvent) => {
      this.setState("error")
      this.events.onError?.(e.message ?? "Vosk error")
    }
    const onState = (e: VoskEvent) => {
      const v = e.value
      if (v === "listening") this.setState("listening")
      if (v === "idle") {
        if (this.state === "listening") this.setState("ready")
      }
    }

    this.unsubscribe.push(this.backend.on("partial", onPartial))
    this.unsubscribe.push(this.backend.on("result", onResult))
    this.unsubscribe.push(this.backend.on("error", onError))
    this.unsubscribe.push(this.backend.on("state", onState))
  }

  async start(): Promise<void> {
    if (this.state === "listening") return

    try {
      await this.init()
    } catch {
      return
    }

    if (this.state !== "ready") return

    try {
      const phrases = buildPhraseList(getActiveGrammar())
      await this.backend.start(phrases)
      this.setState("listening")
      this.scheduleAutoStop()
    } catch (e) {
      this.setState("error")
      this.events.onError?.(`start: ${String(e)}`)
    }
  }

  async stop(): Promise<void> {
    if (this.listeningTimer) {
      clearTimeout(this.listeningTimer)
      this.listeningTimer = null
    }
    if (this.state !== "listening") return
    try {
      await this.backend.stop()
      this.setState("ready")
    } catch (e) {
      this.events.onError?.(`stop: ${String(e)}`)
    }
  }

  async toggle(): Promise<void> {
    if (this.state === "listening") return this.stop()
    return this.start()
  }

  destroy(): void {
    if (this.listeningTimer) clearTimeout(this.listeningTimer)
    this.listeningTimer = null
    this.unsubscribe.forEach((u) => {
      try {
        u()
      } catch {}
    })
    this.unsubscribe = []
    this.listenersBound = false
    this.initDone = false
    this.initInFlight = null
    this.backend.destroy().catch(() => {})
    this.setState("uninitialized")
  }

  private scheduleAutoStop() {
    if (this.listeningTimer) clearTimeout(this.listeningTimer)
    this.listeningTimer = setTimeout(() => {
      this.stop().catch(() => {})
    }, this.maxListenMs)
  }
}
