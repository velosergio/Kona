import { Download, Mic } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export interface VoskInstallerScreenProps {
  progress: number
  statusText: string
  error: string | null
  isInstalling: boolean
  onRetry: () => void
}

export function VoskInstallerScreen({
  progress,
  statusText,
  error,
  isInstalling,
  onRetry,
}: VoskInstallerScreenProps) {
  const safeProgress = Math.max(0, Math.min(100, Math.round(progress)))

  return (
    <div className="min-h-screen w-full bg-background px-4 py-6">
      <div className="mx-auto flex min-h-[88vh] w-full max-w-md items-center justify-center">
        <Card className="w-full border-primary/20">
          <CardHeader className="items-center text-center">
            <div className="relative mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Mic className="h-7 w-7" />
              <Download className="absolute -right-1 -top-1 h-4 w-4 rounded-full bg-background p-0.5" />
            </div>
            <CardTitle>Preparando reconocimiento de voz</CardTitle>
            <CardDescription>
              Estamos instalando Vosk para usar comandos de voz sin conexion.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{statusText}</span>
                <span>{safeProgress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
                  style={{ width: `${safeProgress}%` }}
                />
              </div>
            </div>

            {error ? (
              <div className="space-y-3">
                <p className="text-sm text-destructive">{error}</p>
                <Button onClick={onRetry} disabled={isInstalling} className="w-full">
                  Reintentar descarga
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Este proceso puede tardar unos segundos. No cierres la app.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
