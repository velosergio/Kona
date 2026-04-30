import { isCordova } from "@/lib/utils"

export type VoskEventType =
  | "partial"
  | "result"
  | "error"
  | "state"
  | "progress"
  | "install_state"

export type VoskInstallState = "not_installed" | "downloading" | "installed" | "failed"

export interface VoskEvent {
  type: VoskEventType
  text?: string
  raw?: string
  value?: unknown
  message?: string
}

export interface KonaVoskApi {
  init(options?: Record<string, unknown>): Promise<unknown>
  getInstallState(): Promise<VoskInstallState | string>
  installModel(options?: { url?: string }): Promise<unknown>
  start(grammar: string[]): Promise<unknown>
  stop(): Promise<unknown>
  destroy(): Promise<unknown>
  requestMicPermission(): Promise<unknown>
  on(type: VoskEventType, cb: (event: VoskEvent) => void): () => void
  off(type: VoskEventType, cb: (event: VoskEvent) => void): void
}

export function getKonaVosk(): KonaVoskApi | null {
  if (!isCordova()) return null
  const api = window.KonaVosk
  return (api as KonaVoskApi | undefined) ?? null
}

export function isVoskAvailable(): boolean {
  return getKonaVosk() !== null
}

const browserState = {
  initialized: false,
  fallbackHandlers: new Map<VoskEventType, Set<(e: VoskEvent) => void>>(),
}

function emitFallback(type: VoskEventType, e: VoskEvent) {
  const set = browserState.fallbackHandlers.get(type)
  if (!set) return
  for (const cb of set) cb(e)
}

export const browserFallback: KonaVoskApi = {
  async init() {
    browserState.initialized = true
    return "browser-fallback"
  },
  async getInstallState() {
    return "installed"
  },
  async installModel() {
    return "browser-fallback"
  },
  async start() {
    emitFallback("error", {
      type: "error",
      message:
        "Vosk solo esta disponible en el APK Cordova. En navegador no hay reconocimiento de voz.",
    })
  },
  async stop() {
    emitFallback("state", { type: "state", value: "idle" })
  },
  async destroy() {
    browserState.initialized = false
  },
  async requestMicPermission() {
    return "browser"
  },
  on(type, cb) {
    if (!browserState.fallbackHandlers.has(type)) {
      browserState.fallbackHandlers.set(type, new Set())
    }
    browserState.fallbackHandlers.get(type)!.add(cb)
    return () => {
      browserState.fallbackHandlers.get(type)?.delete(cb)
    }
  },
  off(type, cb) {
    browserState.fallbackHandlers.get(type)?.delete(cb)
  },
}

export function getVoskBackend(): KonaVoskApi {
  return getKonaVosk() ?? browserFallback
}
