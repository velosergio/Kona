export function stripDiacritics(input: string): string {
  return input.normalize("NFD").replace(/\p{Diacritic}/gu, "")
}

export function normalize(input: string | undefined | null): string {
  if (!input) return ""
  return stripDiacritics(input)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s%]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function tokenize(input: string): string[] {
  const n = normalize(input)
  return n.length === 0 ? [] : n.split(" ")
}

export function stripWakeWord(text: string, wakeWords: string[]): string {
  const norm = normalize(text)
  for (const w of wakeWords.map(normalize)) {
    if (w && norm.startsWith(`${w} `)) return norm.slice(w.length + 1)
    if (w && norm === w) return ""
  }
  return norm
}
