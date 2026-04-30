import { Droplet, Power } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useEsp32 } from "@/hooks/use-esp32"
import { cn } from "@/lib/utils"

const PUMP_IDS = ["A", "B", "C", "D"] as const

export function PumpGrid() {
  const { status, setPump, allOff } = useEsp32()
  const pumps = status?.pumps ?? [false, false, false, false]

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold tracking-tight">Bombas</div>
          <Button variant="outline" size="sm" onClick={() => allOff()} className="gap-2">
            <Power className="h-3.5 w-3.5" />
            Apagar todo
          </Button>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {pumps.map((on, i) => (
            <button
              key={PUMP_IDS[i] ?? `pump-${i}`}
              type="button"
              onClick={() => setPump(i, !on)}
              className={cn(
                "flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 transition-all active:scale-95",
                on
                  ? "border-primary/40 bg-primary/15 text-primary shadow-[0_4px_20px_rgba(125,184,40,0.18)]"
                  : "border-border bg-muted/30 text-muted-foreground",
              )}
              aria-pressed={on}
              aria-label={`Bomba ${i + 1}`}
            >
              <Droplet className={cn("h-5 w-5", on ? "fill-primary/30" : "")} />
              <span className="text-[11px] font-medium">B{i + 1}</span>
              <span
                className={cn(
                  "text-[10px] uppercase tracking-wide",
                  on ? "text-primary" : "text-muted-foreground/70",
                )}
              >
                {on ? "ON" : "OFF"}
              </span>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
