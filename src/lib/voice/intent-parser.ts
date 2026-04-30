import { getActiveGrammar, type VoiceGrammar } from "./grammar"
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

function templateToRelaxedRegex(tpl: string): RegExp {
  const escaped = tpl
    .replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")
    .replace(/\\\{n\\\}/g, "(?<n>[\\w%]+(?:\\s+y\\s+\\w+)?)")
    .replace(/\\\{id\\\}/g, "(?<id>[\\w]+)")
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`, "i")
}

function normalizeTemplate(input: string): string {
  // Preserva placeholders antes de normalizar para no perder {n}/{id}.
  return normalize(input.replaceAll("{n}", "__PH_N__").replaceAll("{id}", "__PH_ID__"))
    .replaceAll("__ph_n__", "{n}")
    .replaceAll("__ph_id__", "{id}")
}

function parseNumberToken(token: string, g: VoiceGrammar): number | null {
  if (!token) return null
  const cleaned = normalize(token.replace(/%/g, "").trim())
  if (/^\d+$/.test(cleaned)) {
    const n = Number.parseInt(cleaned, 10)
    return Number.isNaN(n) ? null : n
  }
  const numberWords = Object.fromEntries(
    Object.entries(g.numberWords).map(([k, v]) => [normalize(k), v]),
  ) as Record<string, number>
  if (cleaned in numberWords) return numberWords[cleaned]
  const parts = cleaned.split(/\s+/)
  if (parts.length >= 3 && parts[1] === "y") {
    const a = numberWords[parts[0]]
    const b = numberWords[parts.slice(2).join(" ")]
    if (a != null && b != null) return a + b
  }
  return null
}

function parsePumpId(token: string, g: VoiceGrammar): number | null {
  if (!token) return null
  const t = normalize(token.trim())
  if (/^\d+$/.test(t)) {
    const n = Number.parseInt(t, 10) - 1
    return n >= 0 && n < 4 ? n : null
  }
  const ordinalWords = Object.fromEntries(
    Object.entries(g.ordinalWords).map(([k, v]) => [normalize(k), v]),
  ) as Record<string, number>
  const numberWords = Object.fromEntries(
    Object.entries(g.numberWords).map(([k, v]) => [normalize(k), v]),
  ) as Record<string, number>
  if (t in ordinalWords) return ordinalWords[t]
  if (t in numberWords) {
    const v = numberWords[t] - 1
    return v >= 0 && v < 4 ? v : null
  }
  return null
}

function removeNoiseWords(text: string): string {
  // Palabras de relleno frecuentes en habla natural.
  return text
    .split(/\s+/)
    .filter(
      (w) =>
        ![
          "por",
          "favor",
          "ahora",
          "oye",
          "ok",
          "okay",
          "hola",
          "eh",
          "mmm",
          "mm",
          "please",
          "gracias",
        ].includes(w),
    )
    .join(" ")
    .trim()
}

function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => text.includes(w))
}

function parseNumberAnywhere(text: string, g: VoiceGrammar): number | null {
  const digit = text.match(/\b(\d{1,3})\b/)
  if (digit?.[1]) return clampLevel(snap(Number(digit[1]), g.snapStep), g)

  const normalizedNumberWords = Object.keys(g.numberWords)
    .map((w) => normalize(w))
    .sort((a, b) => b.length - a.length)
  for (const w of normalizedNumberWords) {
    if (!text.includes(w)) continue
    const n = parseNumberToken(w, g)
    if (n != null) return clampLevel(snap(n, g.snapStep), g)
  }
  return null
}

function parsePumpIdAnywhere(text: string, g: VoiceGrammar): number | null {
  const digit = text.match(/\bbomba\s+(\d)\b/)
  if (digit?.[1]) {
    const n = Number.parseInt(digit[1], 10) - 1
    if (n >= 0 && n < 4) return n
  }

  const words = text.split(/\s+/)
  const bombaIndex = words.findIndex((w) => w === "bomba" || w === "bombas")
  if (bombaIndex >= 0 && bombaIndex + 1 < words.length) {
    return parsePumpId(words[bombaIndex + 1], g)
  }
  return null
}

function parseIntentByKeywords(text: string, raw: string, confidence: number, g: VoiceGrammar): ParsedIntent {
  const t = removeNoiseWords(text)

  if (hasAny(t, ["estado", "como estas", "que pasa"])) {
    return { intent: "status", raw, text, params: {}, confidence }
  }
  if (
    hasAny(t, ["apaga todo", "apagar todo", "deten todo", "detener todo", "para todo", "alto"]) ||
    (hasAny(t, ["todo"]) && hasAny(t, ["apaga", "apagar", "deten", "detener", "para"]))
  ) {
    return { intent: "all_off", raw, text, params: {}, confidence }
  }
  if (
    hasAny(t, ["enciende todo", "encender todo", "prende todo", "prender todo", "inicia todo", "iniciar todo"]) ||
    (hasAny(t, ["todo"]) && hasAny(t, ["enciende", "encender", "prende", "prender", "inicia", "iniciar"]))
  ) {
    return { intent: "all_on", raw, text, params: {}, confidence }
  }

  if (hasAny(t, ["sube", "subir", "aumenta", "aumentar", "mas potencia"])) {
    return {
      intent: "power_up",
      raw,
      text,
      params: { delta: g.stepDelta },
      confidence,
    }
  }
  if (hasAny(t, ["baja", "bajar", "reduce", "reducir", "menos potencia"])) {
    return {
      intent: "power_down",
      raw,
      text,
      params: { delta: -g.stepDelta },
      confidence,
    }
  }

  const maybePump = hasAny(t, ["bomba", "bombas"])
  if (maybePump) {
    const pumpId = parsePumpIdAnywhere(t, g)
    if (pumpId != null && hasAny(t, ["enciende", "encender", "prende", "prender", "activa", "activar"])) {
      return { intent: "pump_on", raw, text, params: { pumpId }, confidence }
    }
    if (pumpId != null && hasAny(t, ["apaga", "apagar", "deten", "detener", "desactiva", "desactivar"])) {
      return { intent: "pump_off", raw, text, params: { pumpId }, confidence }
    }
  }

  const maybePower = hasAny(t, ["potencia", "nivel", "por ciento", "porciento", "por ciento"])
  if (maybePower || /\b\d{1,3}\b/.test(t)) {
    const level = parseNumberAnywhere(t, g)
    if (level != null) {
      return { intent: "power_set", raw, text, params: { level }, confidence }
    }
  }

  return {
    intent: "unknown",
    raw,
    text,
    params: {},
    confidence,
  }
}

export function parseIntent(
  rawInput: string,
  confidence = 1,
  g: VoiceGrammar = getActiveGrammar(),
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
  const parsers = [templateToRegex, templateToRelaxedRegex]

  for (const toRegex of parsers) {
    for (const [intent, templates] of Object.entries(g.commands)) {
      for (const tpl of templates) {
        const normalizedTpl = normalizeTemplate(tpl)
        const regex = toRegex(normalizedTpl)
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
  }

  return parseIntentByKeywords(text, raw, confidence, g)
}

function clampLevel(value: number, g: VoiceGrammar): number {
  return Math.min(Math.max(value, g.minLevel), g.maxLevel)
}

function snap(value: number, step: number): number {
  return Math.round(value / step) * step
}
