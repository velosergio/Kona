import { create } from "zustand"
import type { DeviceStatus } from "@/lib/network/esp32-client"

export type ConnectionState = "idle" | "searching" | "connected" | "disconnected" | "error"

export interface KonaStore {
  baseUrl: string | null
  ip: string | null
  via: "mdns" | "scan" | "preconfigured" | null
  connection: ConnectionState
  status: DeviceStatus | null
  lastError: string | null
  setEndpoint(baseUrl: string | null, ip: string | null, via: KonaStore["via"]): void
  setConnection(state: ConnectionState): void
  setStatus(status: DeviceStatus | null): void
  setError(err: string | null): void
}

export const useKonaStore = create<KonaStore>((set) => ({
  baseUrl: null,
  ip: null,
  via: null,
  connection: "idle",
  status: null,
  lastError: null,
  setEndpoint(baseUrl, ip, via) {
    set({ baseUrl, ip, via })
  },
  setConnection(state) {
    set({ connection: state })
  },
  setStatus(status) {
    set({ status })
  },
  setError(err) {
    set({ lastError: err })
  },
}))
