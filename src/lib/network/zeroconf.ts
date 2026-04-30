import { isCordova } from "@/lib/utils"

export interface ZeroconfService {
  name: string
  type: string
  domain: string
  port?: number
  hostname?: string
  ipv4Addresses?: string[]
  ipv6Addresses?: string[]
}

export interface ZeroconfResult {
  action: "added" | "resolved" | "removed"
  service: ZeroconfService
}

export interface ZeroconfPlugin {
  watch(
    type: string,
    domain: string,
    success: (r: ZeroconfResult) => void,
    error?: (e: unknown) => void,
  ): void
  unwatch(type: string, domain: string): void
  close?: () => void
}

export function getZeroconf(): ZeroconfPlugin | null {
  if (!isCordova()) return null
  const plugin = window.cordova?.plugins?.zeroconf
  return (plugin as ZeroconfPlugin | undefined) ?? null
}

const KONA_SERVICE_TYPE = "_kona._tcp."
const KONA_DOMAIN = "local."

export interface DiscoveredKona {
  ip: string
  hostname?: string
  port: number
}

export function watchKonaService(
  onFound: (d: DiscoveredKona) => void,
  timeoutMs = 3500,
): { stop: () => void } {
  const zeroconf = getZeroconf()
  if (!zeroconf) {
    return { stop: () => {} }
  }

  let stopped = false
  const stop = () => {
    if (stopped) return
    stopped = true
    try {
      zeroconf.unwatch(KONA_SERVICE_TYPE, KONA_DOMAIN)
    } catch {
      // ignore
    }
  }

  zeroconf.watch(
    KONA_SERVICE_TYPE,
    KONA_DOMAIN,
    (result) => {
      if (stopped) return
      if (result.action !== "resolved") return
      const ip = result.service.ipv4Addresses?.[0]
      if (!ip) return
      onFound({
        ip,
        hostname: result.service.hostname,
        port: result.service.port ?? 80,
      })
    },
    () => {},
  )

  setTimeout(stop, timeoutMs)
  return { stop }
}
