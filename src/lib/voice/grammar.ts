import grammar from "@/config/voice-grammar.json"

export interface VoiceGrammar {
  wakeWords: string[]
  commands: Record<string, string[]>
  numberWords: Record<string, number>
  ordinalWords: Record<string, number>
  stepDelta: number
  snapStep: number
  minLevel: number
  maxLevel: number
  confidenceThreshold: number
}

const STORAGE_KEY = "kona.voiceGrammar.v1"

export const voiceGrammar = grammar as VoiceGrammar

function cloneGrammar(g: VoiceGrammar): VoiceGrammar {
  return JSON.parse(JSON.stringify(g)) as VoiceGrammar
}

function normalizeCommands(input: unknown): Record<string, string[]> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {}
  const out: Record<string, string[]> = {}
  for (const [command, value] of Object.entries(input)) {
    if (!Array.isArray(value)) continue
    const cleanPhrases = value
      .map((p) => (typeof p === "string" ? p.trim() : ""))
      .filter((p) => p.length > 0)
    if (cleanPhrases.length > 0) {
      out[command] = Array.from(new Set(cleanPhrases))
    }
  }
  return out
}

function normalizeWordMap(input: unknown): Record<string, number> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {}
  const out: Record<string, number> = {}
  for (const [word, value] of Object.entries(input)) {
    const key = String(word).trim()
    const num = Number(value)
    if (!key || Number.isNaN(num)) continue
    out[key.toLowerCase()] = num
  }
  return out
}

function normalizeStringArray(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  return Array.from(
    new Set(
      input.map((v) => (typeof v === "string" ? v.trim().toLowerCase() : "")).filter(Boolean),
    ),
  )
}

function normalizeNumber(input: unknown, fallback: number): number {
  const n = Number(input)
  return Number.isFinite(n) ? n : fallback
}

export function sanitizeVoiceGrammar(input: unknown): VoiceGrammar {
  const base = voiceGrammar
  const data = input && typeof input === "object" ? (input as Partial<VoiceGrammar>) : {}

  const minLevel = normalizeNumber(data.minLevel, base.minLevel)
  const maxLevel = normalizeNumber(data.maxLevel, base.maxLevel)

  return {
    wakeWords: normalizeStringArray(data.wakeWords).length
      ? normalizeStringArray(data.wakeWords)
      : cloneGrammar(base).wakeWords,
    commands: Object.keys(normalizeCommands(data.commands)).length
      ? normalizeCommands(data.commands)
      : cloneGrammar(base).commands,
    numberWords: Object.keys(normalizeWordMap(data.numberWords)).length
      ? normalizeWordMap(data.numberWords)
      : cloneGrammar(base).numberWords,
    ordinalWords: Object.keys(normalizeWordMap(data.ordinalWords)).length
      ? normalizeWordMap(data.ordinalWords)
      : cloneGrammar(base).ordinalWords,
    stepDelta: normalizeNumber(data.stepDelta, base.stepDelta),
    snapStep: normalizeNumber(data.snapStep, base.snapStep),
    minLevel,
    maxLevel: Math.max(maxLevel, minLevel),
    confidenceThreshold: normalizeNumber(data.confidenceThreshold, base.confidenceThreshold),
  }
}

export function getDefaultGrammar(): VoiceGrammar {
  return cloneGrammar(voiceGrammar)
}

export function getActiveGrammar(): VoiceGrammar {
  if (typeof window === "undefined") return getDefaultGrammar()
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) return getDefaultGrammar()
  try {
    const parsed = JSON.parse(raw) as unknown
    return sanitizeVoiceGrammar(parsed)
  } catch {
    return getDefaultGrammar()
  }
}

export function saveGrammar(next: VoiceGrammar): VoiceGrammar {
  const clean = sanitizeVoiceGrammar(next)
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean))
  }
  return clean
}

export function resetGrammar(): VoiceGrammar {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(STORAGE_KEY)
  }
  return getDefaultGrammar()
}

export function buildPhraseList(g: VoiceGrammar = voiceGrammar): string[] {
  const phrases = new Set<string>()
  for (const w of g.wakeWords) phrases.add(w.toLowerCase())
  for (const list of Object.values(g.commands)) {
    for (const tpl of list) {
      const base = tpl
        .replace(/\{n\}/g, "")
        .replace(/\{id\}/g, "")
        .replace(/\s+/g, " ")
        .trim()
      if (base) phrases.add(base.toLowerCase())
    }
  }

  for (const word of Object.keys(g.numberWords)) phrases.add(word.toLowerCase())
  for (const word of Object.keys(g.ordinalWords)) phrases.add(word.toLowerCase())

  for (let n = 0; n <= 100; n += 5) phrases.add(String(n))

  phrases.add("[unk]")
  return Array.from(phrases)
}
