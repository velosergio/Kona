import { useEffect } from "react"
import { CircularVolume } from "@/components/circular-volume"
import { ConnectionStatus } from "@/components/connection-status"
import { GrammarManager } from "@/components/grammar-manager"
import { HelpPanel } from "@/components/help-panel"
import { PumpGrid } from "@/components/pump-grid"
import { TooltipProvider } from "@/components/ui/tooltip"
import { VoiceControl } from "@/components/voice-control"
import { useDiscovery } from "@/hooks/use-discovery"
import { useEsp32 } from "@/hooks/use-esp32"
import { publicAsset } from "@/lib/public-asset"

export function Home() {
  useDiscovery(true)
  const { status, setLevel } = useEsp32()
  const level = status?.level ?? 0

  useEffect(() => {
    document.documentElement.classList.remove("dark")
  }, [])

  return (
    <TooltipProvider delayDuration={120}>
      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col gap-4 p-4 pb-10">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src={publicAsset("kona.svg")} alt="Kona" className="h-9" />
          </div>
          <div className="flex items-center gap-2">
            <GrammarManager />
            <HelpPanel />
          </div>
        </header>

        <ConnectionStatus />

        <div className="flex justify-center pt-2">
          <CircularVolume value={level} onCommit={(v) => setLevel(v)} size={300} step={25} />
        </div>

        <VoiceControl />

        <PumpGrid />

        <footer className="pt-2 text-center text-[11px] text-muted-foreground">
          Kona - Areandina - Hotspot SSID "Kona" / pass 12345678
        </footer>
      </div>
    </TooltipProvider>
  )
}
