import { ChevronRight, HelpCircle, Mic, Volume2, Wifi } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

const STEPS = [
  {
    icon: Wifi,
    title: "Activa tu hotspot",
    body: (
      <>
        En tu telefono activa <Badge variant="secondary">Compartir datos</Badge> con red WiFi y
        configura asi:
        <ul className="mt-2 space-y-1.5 rounded-lg border bg-muted/40 p-3 font-mono text-xs">
          <li>
            SSID: <span className="font-bold">Kona</span>
          </li>
          <li>
            Password: <span className="font-bold">12345678</span>
          </li>
          <li>Banda: 2.4 GHz</li>
          <li>Datos moviles: ON (para internet)</li>
        </ul>
      </>
    ),
  },
  {
    icon: ChevronRight,
    title: "Enciende la ESP32",
    body: (
      <>
        Conecta la ESP32 con el firmware <code>esp32_new.ino</code>. Se conectara automaticamente a
        tu hotspot <b>Kona</b> y se anunciara como <code>kona.local</code> via mDNS.
      </>
    ),
  },
  {
    icon: Wifi,
    title: "La app la encuentra sola",
    body: (
      <>
        Pulsa <Badge variant="outline">Buscar</Badge> si no se conecta sola. La app intenta primero{" "}
        <b>mDNS</b> y luego escanea las redes locales mas comunes (192.168.x, 10.0.0.x,
        172.20.10.x).
      </>
    ),
  },
  {
    icon: Volume2,
    title: "Control circular",
    body: (
      <>
        Arrastra la perilla en pasos de 25%. Cada nivel activa una bomba mas (25%, 50%, 75%, 100%).
        0% apaga todo.
      </>
    ),
  },
  {
    icon: Mic,
    title: "Comandos de voz",
    body: (
      <>
        Toca el boton del microfono y di un comando, por ejemplo:
        <ul className="mt-2 grid list-disc gap-1 pl-5 text-sm">
          <li>"potencia 50"</li>
          <li>"sube" / "baja"</li>
          <li>"apagar todo"</li>
          <li>"encender bomba dos"</li>
        </ul>
        Puedes editar la grammar desde el boton <code className="text-xs">Grammar</code> en la
        pantalla principal.
      </>
    ),
  },
]

export function HelpPanel() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <HelpCircle className="h-4 w-4" />
          Ayuda
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Como conectar Kona</DialogTitle>
          <DialogDescription>
            Sigue estos pasos para usar la app con tu ESP32 sobre el hotspot.
          </DialogDescription>
        </DialogHeader>
        <ol className="space-y-4">
          {STEPS.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="flex gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                <Icon className="h-4.5 w-4.5" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                    Paso {i + 1}
                  </span>
                </div>
                <h4 className="mt-0.5 text-sm font-semibold">{title}</h4>
                <div className="mt-1 text-sm text-muted-foreground">{body}</div>
              </div>
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  )
}
