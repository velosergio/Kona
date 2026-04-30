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

export const voiceGrammar = grammar as VoiceGrammar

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
