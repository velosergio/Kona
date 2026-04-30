import { Loader2, RefreshCw, Wifi, WifiOff } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useDiscovery } from "@/hooks/use-discovery"
import { useKonaStore } from "@/lib/store"
import { cn } from "@/lib/utils"

export function ConnectionStatus() {
  const { search } = useDiscovery(false)
  const connection = useKonaStore((s) => s.connection)
  const ip = useKonaStore((s) => s.ip)
  const via = useKonaStore((s) => s.via)
  const lastError = useKonaStore((s) => s.lastError)

  const isSearching = connection === "searching"
  const isConnected = connection === "connected"

  return (
    <div className="flex w-full items-center justify-between gap-2 rounded-2xl border bg-card/50 p-3 backdrop-blur">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-full border",
            isConnected
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
              : isSearching
                ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300"
                : "border-destructive/40 bg-destructive/10 text-destructive",
          )}
        >
          {isSearching ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : isConnected ? (
            <Wifi className="h-5 w-5" />
          ) : (
            <WifiOff className="h-5 w-5" />
          )}
        </div>
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">
              {isConnected ? "Conectado" : isSearching ? "Buscando ESP32..." : "Sin conexion"}
            </span>
            {via && isConnected && (
              <Badge variant="secondary" className="text-[10px]">
                {via === "mdns" ? "mDNS" : via === "scan" ? "scan" : "manual"}
              </Badge>
            )}
          </div>
          <span className="text-xs text-muted-foreground truncate max-w-[180px]">
            {isConnected
              ? (ip ?? "kona.local")
              : lastError
                ? lastError.slice(0, 60)
                : "ESP32 no encontrada"}
          </span>
        </div>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => search()}
        disabled={isSearching}
        className="gap-2"
      >
        <RefreshCw className={cn("h-4 w-4", isSearching && "animate-spin")} />
        Buscar
      </Button>
    </div>
  )
}
