import { useCallback, useMemo, useState } from "react"
import {
  getActiveGrammar,
  getDefaultGrammar,
  resetGrammar,
  saveGrammar,
  type VoiceGrammar,
} from "@/lib/voice/grammar"

export interface GrammarValidationResult {
  ok: boolean
  reason?: string
}

function normalizePhrase(phrase: string): string {
  return phrase.trim().replace(/\s+/g, " ")
}

function validatePhraseList(
  phrases: string[],
  value: string,
  skipIndex?: number,
): GrammarValidationResult {
  const clean = normalizePhrase(value)
  if (!clean) return { ok: false, reason: "La frase no puede estar vacia." }
  const duplicateIdx = phrases.findIndex(
    (p, idx) => idx !== skipIndex && normalizePhrase(p) === clean,
  )
  if (duplicateIdx !== -1) return { ok: false, reason: "Esa frase ya existe en este comando." }
  return { ok: true }
}

export function useVoiceGrammar() {
  const [grammar, setGrammar] = useState<VoiceGrammar>(() => getActiveGrammar())
  const [error, setError] = useState<string | null>(null)

  const commands = useMemo(() => Object.keys(grammar.commands), [grammar.commands])

  const persist = useCallback((next: VoiceGrammar) => {
    try {
      const saved = saveGrammar(next)
      setGrammar(saved)
      setError(null)
      return saved
    } catch (e) {
      setError(`No se pudo guardar grammar: ${String(e)}`)
      return null
    }
  }, [])

  const addPhrase = useCallback(
    (command: string, value: string): GrammarValidationResult => {
      const phrases = grammar.commands[command] ?? []
      const validation = validatePhraseList(phrases, value)
      if (!validation.ok) return validation
      const clean = normalizePhrase(value)
      const next: VoiceGrammar = {
        ...grammar,
        commands: {
          ...grammar.commands,
          [command]: [...phrases, clean],
        },
      }
      persist(next)
      return { ok: true }
    },
    [grammar, persist],
  )

  const updatePhrase = useCallback(
    (command: string, index: number, value: string): GrammarValidationResult => {
      const phrases = grammar.commands[command] ?? []
      if (!phrases[index]) return { ok: false, reason: "No existe la frase seleccionada." }
      const validation = validatePhraseList(phrases, value, index)
      if (!validation.ok) return validation
      const clean = normalizePhrase(value)
      const updated = phrases.map((p, idx) => (idx === index ? clean : p))
      const next: VoiceGrammar = {
        ...grammar,
        commands: {
          ...grammar.commands,
          [command]: updated,
        },
      }
      persist(next)
      return { ok: true }
    },
    [grammar, persist],
  )

  const removePhrase = useCallback(
    (command: string, index: number) => {
      const phrases = grammar.commands[command] ?? []
      if (!phrases[index]) return false
      const nextList = phrases.filter((_, idx) => idx !== index)
      const next: VoiceGrammar = {
        ...grammar,
        commands: {
          ...grammar.commands,
          [command]: nextList,
        },
      }
      return Boolean(persist(next))
    },
    [grammar, persist],
  )

  const restoreDefaults = useCallback(() => {
    try {
      const reset = resetGrammar()
      setGrammar(reset)
      setError(null)
    } catch (e) {
      setError(`No se pudo restaurar grammar: ${String(e)}`)
    }
  }, [])

  const reload = useCallback(() => {
    setGrammar(getActiveGrammar())
  }, [])

  return {
    grammar,
    commands,
    defaults: getDefaultGrammar(),
    error,
    addPhrase,
    updatePhrase,
    removePhrase,
    restoreDefaults,
    reload,
  }
}
