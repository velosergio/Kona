import { RotateCcw, Settings2, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useVoiceGrammar } from "@/hooks/use-voice-grammar"

export function GrammarManager() {
  const { grammar, commands, error, addPhrase, updatePhrase, removePhrase, restoreDefaults } =
    useVoiceGrammar()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState<Record<string, string>>({})
  const [uiError, setUiError] = useState<string | null>(null)

  const commandList = useMemo(() => commands.sort(), [commands])

  const keyFor = (command: string, idx: number) => `${command}:${idx}`

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Settings2 className="h-4 w-4" />
          Grammar
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar grammar de voz</DialogTitle>
          <DialogDescription>
            CRUD basico de frases por comando. Los cambios se guardan en este dispositivo.
          </DialogDescription>
        </DialogHeader>

        <div className="flex justify-end">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="gap-2"
            onClick={() => {
              restoreDefaults()
              setUiError(null)
              setDrafts({})
              setEditing({})
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Reset defaults
          </Button>
        </div>

        <div className="space-y-5">
          {commandList.map((command) => {
            const phrases = grammar.commands[command] ?? []
            return (
              <section key={command} className="rounded-lg border p-3">
                <h4 className="text-sm font-semibold">{command}</h4>
                <div className="mt-3 space-y-2">
                  {phrases.map((phrase, idx) => {
                    const phraseKey = keyFor(command, idx)
                    const isEditing = editing[phraseKey] != null
                    return (
                      <div key={phraseKey} className="flex items-center gap-2">
                        {isEditing ? (
                          <input
                            className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm"
                            value={editing[phraseKey]}
                            onChange={(e) =>
                              setEditing((prev) => ({ ...prev, [phraseKey]: e.target.value }))
                            }
                          />
                        ) : (
                          <p className="flex-1 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                            {phrase}
                          </p>
                        )}

                        {isEditing ? (
                          <>
                            <Button
                              size="sm"
                              onClick={() => {
                                const result = updatePhrase(command, idx, editing[phraseKey] ?? "")
                                if (!result.ok) {
                                  setUiError(result.reason ?? "No se pudo actualizar frase.")
                                  return
                                }
                                setUiError(null)
                                setEditing((prev) => {
                                  const next = { ...prev }
                                  delete next[phraseKey]
                                  return next
                                })
                              }}
                            >
                              Guardar
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setEditing((prev) => {
                                  const next = { ...prev }
                                  delete next[phraseKey]
                                  return next
                                })
                              }
                            >
                              Cancelar
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setEditing((prev) => ({
                                  ...prev,
                                  [phraseKey]: phrase,
                                }))
                              }
                            >
                              Editar
                            </Button>
                            <Button
                              size="icon"
                              variant="destructive"
                              onClick={() => {
                                const ok = removePhrase(command, idx)
                                if (!ok) setUiError("No se pudo eliminar frase.")
                                else setUiError(null)
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="mt-3 flex gap-2">
                  <input
                    className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm"
                    placeholder="Nueva frase..."
                    value={drafts[command] ?? ""}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [command]: e.target.value }))}
                  />
                  <Button
                    size="sm"
                    onClick={() => {
                      const result = addPhrase(command, drafts[command] ?? "")
                      if (!result.ok) {
                        setUiError(result.reason ?? "No se pudo agregar frase.")
                        return
                      }
                      setUiError(null)
                      setDrafts((prev) => ({ ...prev, [command]: "" }))
                    }}
                  >
                    Agregar
                  </Button>
                </div>
              </section>
            )
          })}
        </div>

        {(uiError || error) && <p className="text-sm text-destructive">{uiError ?? error}</p>}
      </DialogContent>
    </Dialog>
  )
}
