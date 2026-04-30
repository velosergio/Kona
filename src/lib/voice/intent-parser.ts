import { type VoiceGrammar, voiceGrammar } from "./grammar"
import { normalize, stripWakeWord } from "./normalize"

export type IntentName =
  | "all_off"
  | "all_on"
  | "power_set"
  | "power_up"
  | "power_down"
  | "pump_on"
  | "pump_off"
  | "status"
  | "unknown"

export interface ParsedIntent {
  intent: IntentName
  raw: string
  text: string
  params: { level?: number; pumpId?: number; delta?: number }
  confidence: number
}

function templateToRegex(tpl: string): RegExp {
  const escaped = tpl
    .replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")
    .replace(/\\\{n\\\}/g, "(?<n>[\\w%]+(?:\\s+y\\s+\\w+)?)")
    .replace(/\\\{id\\\}/g, "(?<id>[\\w]+)")
  return new RegExp(`^${escaped}$`, "i")
}

function parseNumberToken(token: string, g: VoiceGrammar): number | null {
  if (!token) return null
  const cleaned = token.replace(/%/g, "").trim()
  if (/^\d+$/.test(cleaned)) {
    const n = Number.parseInt(cleaned, 10)
    return Number.isNaN(n) ? null : n
  }
  if (cleaned in g.numberWords) return g.numberWords[cleaned]
  const parts = cleaned.split(/\s+/)
  if (parts.length >= 3 && parts[1] === "y") {
    const a = g.numberWords[parts[0]]
    const b = g.numberWords[parts.slice(2).join(" ")]
    if (a != null && b != null) return a + b
  }
  return null
}

function parsePumpId(token: string, g: VoiceGrammar): number | null {
  if (!token) return null
  const t = token.trim()
  if (/^\d+$/.test(t)) {
    const n = Number.parseInt(t, 10) - 1
    return n >= 0 && n < 4 ? n : null
  }
  if (t in g.ordinalWords) return g.ordinalWords[t]
  if (t in g.numberWords) {
    const v = g.numberWords[t] - 1
    return v >= 0 && v < 4 ? v : null
  }
  return null
}

export function parseIntent(
  rawInput: string,
  confidence = 1,
  g: VoiceGrammar = voiceGrammar,
): ParsedIntent {
  const raw = rawInput ?? ""
  const text = stripWakeWord(normalize(raw), g.wakeWords)

  const empty: ParsedIntent = {
    intent: "unknown",
    raw,
    text,
    params: {},
    confidence,
  }

  if (!text) return empty

  for (const [intent, templates] of Object.entries(g.commands)) {
    for (const tpl of templates) {
      const normalizedTpl = normalize(tpl)
      const regex = templateToRegex(normalizedTpl)
      const match = regex.exec(text)
      if (!match) continue

      const params: ParsedIntent["params"] = {}
      const groups = match.groups || {}

      if (groups.n != null) {
        const num = parseNumberToken(groups.n, g)
        if (num == null) continue
        params.level = clampLevel(snap(num, g.snapStep), g)
      }
      if (groups.id != null) {
        const pid = parsePumpId(groups.id, g)
        if (pid == null) continue
        params.pumpId = pid
      }
      if (intent === "power_up") params.delta = g.stepDelta
      if (intent === "power_down") params.delta = -g.stepDelta

      return {
        intent: intent as IntentName,
        raw,
        text,
        params,
        confidence,
      }
    }
  }

  return empty
}

function clampLevel(value: number, g: VoiceGrammar): number {
  return Math.min(Math.max(value, g.minLevel), g.maxLevel)
}

function snap(value: number, step: number): number {
  return Math.round(value / step) * step
}
