import { useCallback, useEffect, useRef, useState } from "react"
import { SplashScreen } from "@/components/splash-screen"
import { VoskInstallerScreen } from "@/components/vosk-installer-screen"
import {
  getVoskBackend,
  type VoskEvent,
  type VoskInstallState,
} from "@/lib/voice/vosk-backend"
import { isCordova } from "@/lib/utils"
import { Home } from "@/pages/home"

const RELOAD_ONCE_KEY = "kona-vosk-reload-once"
const MODEL_URL = "https://alphacephei.com/vosk/models/vosk-model-small-es-0.42.zip"

type BootPhase = "splash" | "installer" | "home"

export function App() {
  const [phase, setPhase] = useState<BootPhase>("splash")
  const [progress, setProgress] = useState(0)
  const [isInstalling, setIsInstalling] = useState(false)
  const [installError, setInstallError] = useState<string | null>(null)
  const [statusText, setStatusText] = useState("Comprobando instalacion...")
  const installInFlightRef = useRef(false)
  const subscriptionsRef = useRef<Array<() => void>>([])

  const clearSubscriptions = useCallback(() => {
    subscriptionsRef.current.forEach((off) => {
      try {
        off()
      } catch {
        // ignore
      }
    })
    subscriptionsRef.current = []
  }, [])

  const statusLabel = useCallback((stage: string): string => {
    switch (stage) {
      case "starting":
        return "Iniciando descarga..."
      case "downloading":
        return "Descargando modelo de voz..."
      case "extracting":
        return "Extrayendo archivos..."
      case "verifying":
        return "Verificando instalacion..."
      case "finalizing":
        return "Finalizando instalacion..."
      case "fallback_assets":
        return "Red inestable. Instalando modelo local de respaldo..."
      case "completed":
        return "Instalacion completa. Reiniciando app..."
      default:
        return "Preparando instalacion..."
    }
  }, [])

  const startInstall = useCallback(async () => {
    if (installInFlightRef.current) return
    const backend = getVoskBackend()
    if (!isCordova()) {
      setPhase("home")
      return
    }

    installInFlightRef.current = true
    setInstallError(null)
    setIsInstalling(true)
    setProgress(1)
    setStatusText("Iniciando descarga...")

    try {
      await backend.installModel({ url: MODEL_URL })
      sessionStorage.setItem(RELOAD_ONCE_KEY, "1")
      window.location.reload()
    } catch (e) {
      setInstallError(`Error instalando Vosk: ${String(e)}`)
      setStatusText("La descarga fallo. Puedes reintentar.")
      setIsInstalling(false)
      installInFlightRef.current = false
    }
  }, [])

  useEffect(() => {
    const previouslyShown = sessionStorage.getItem("kona-splash")
    if (previouslyShown === "1") {
      setPhase("installer")
    }
  }, [])

  useEffect(() => {
    if (phase !== "installer") return
    const backend = getVoskBackend()
    clearSubscriptions()
    subscriptionsRef.current.push(
      backend.on("progress", (e: VoskEvent) => {
        const value = e.value
        if (!value || typeof value !== "object") return
        const maybeProgress = (value as { progress?: unknown }).progress
        const maybeStage = (value as { stage?: unknown }).stage
        if (typeof maybeProgress === "number") {
          setProgress(Math.max(0, Math.min(100, maybeProgress)))
        }
        if (typeof maybeStage === "string") {
          setStatusText(statusLabel(maybeStage))
        }
      }),
    )
    subscriptionsRef.current.push(
      backend.on("install_state", (e: VoskEvent) => {
        const v = typeof e.value === "string" ? e.value : ""
        if (v === "downloading") setStatusText("Descargando modelo de voz...")
        if (v === "installed") setStatusText("Instalacion completa. Reiniciando app...")
      }),
    )
    subscriptionsRef.current.push(
      backend.on("error", (e: VoskEvent) => {
        if (!isInstalling) return
        setInstallError(e.message ?? "Error durante instalacion de Vosk.")
      }),
    )
    return clearSubscriptions
  }, [clearSubscriptions, isInstalling, phase, statusLabel])

  const resolveBootFlow = useCallback(async () => {
    if (!isCordova()) {
      setPhase("home")
      return
    }
    const backend = getVoskBackend()
    let installState: VoskInstallState | string = "not_installed"
    try {
      installState = await backend.getInstallState()
    } catch {
      installState = "not_installed"
    }

    const hasReloadGuard = sessionStorage.getItem(RELOAD_ONCE_KEY) === "1"
    if (installState === "installed") {
      if (hasReloadGuard) {
        sessionStorage.removeItem(RELOAD_ONCE_KEY)
      }
      setPhase("home")
      return
    }

    if (hasReloadGuard) {
      sessionStorage.removeItem(RELOAD_ONCE_KEY)
      setInstallError("La instalacion no se completo correctamente. Reintentemos.")
      setIsInstalling(false)
      installInFlightRef.current = false
      setPhase("installer")
      return
    }

    setPhase("installer")
    void startInstall()
  }, [startInstall])

  useEffect(() => {
    if (phase !== "installer") return
    if (isCordova()) {
      void resolveBootFlow()
    } else {
      setPhase("home")
    }
  }, [phase, resolveBootFlow])

  const handleSplashDone = () => {
    sessionStorage.setItem("kona-splash", "1")
    setPhase("installer")
  }

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      {phase === "splash" ? (
        <SplashScreen onDone={handleSplashDone} />
      ) : null}
      {phase === "installer" ? (
        <VoskInstallerScreen
          progress={progress}
          statusText={statusText}
          error={installError}
          isInstalling={isInstalling}
          onRetry={() => {
            installInFlightRef.current = false
            void startInstall()
          }}
        />
      ) : null}
      {phase === "home" ? <Home /> : null}
    </div>
  )
}
