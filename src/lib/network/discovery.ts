import { type DiscoveredKona, watchKonaService } from "./zeroconf"

export interface DiscoveryResult {
  baseUrl: string
  ip: string
  hostname?: string
  via: "mdns" | "scan" | "preconfigured"
}

const COMMON_SUBNETS = [
  "192.168.43",
  "192.168.137",
  "192.168.1",
  "192.168.0",
  "10.0.0",
  "172.20.10",
]
const PORT = 80
const PING_TIMEOUT_MS = 500

async function pingIp(ip: string, signal: AbortSignal): Promise<DiscoveryResult | null> {
  const url = `http://${ip}:${PORT}`
  try {
    const res = await fetch(`${url}/kona-ping`, { signal })
    if (!res.ok) return null
    const data = (await res.json()) as { device?: string }
    if (data?.device !== "kona") return null
    return { baseUrl: url, ip, via: "scan" }
  } catch {
    return null
  }
}

async function scanSubnet(subnet: string, signal: AbortSignal): Promise<DiscoveryResult | null> {
  return new Promise<DiscoveryResult | null>((resolve) => {
    let resolved = false
    let pending = 0
    const finish = (val: DiscoveryResult | null) => {
      if (resolved) return
      resolved = true
      resolve(val)
    }

    const onAbort = () => finish(null)
    signal.addEventListener("abort", onAbort, { once: true })

    const inFlight: Promise<unknown>[] = []
    const concurrency = 24
    let i = 1

    const launchNext = (): void => {
      while (pending < concurrency && i <= 254 && !resolved) {
        const ip = `${subnet}.${i++}`
        pending++
        const p = pingIp(ip, signal).then((r) => {
          pending--
          if (r) {
            finish(r)
          } else if (!resolved && i <= 254) {
            launchNext()
          } else if (!resolved && pending === 0) {
            finish(null)
          }
        })
        inFlight.push(p)
      }
    }

    launchNext()
    if (i > 254 && pending === 0) finish(null)
  })
}

async function tryMdns(timeoutMs: number): Promise<DiscoveryResult | null> {
  return new Promise<DiscoveryResult | null>((resolve) => {
    let done = false
    const finish = (r: DiscoveryResult | null) => {
      if (done) return
      done = true
      handle.stop()
      resolve(r)
    }
    const onFound = (d: DiscoveredKona) => {
      const port = d.port || 80
      finish({
        baseUrl: `http://${d.ip}:${port}`,
        ip: d.ip,
        hostname: d.hostname,
        via: "mdns",
      })
    }
    const handle = watchKonaService(onFound, timeoutMs)
    setTimeout(() => finish(null), timeoutMs + 200)
  })
}

async function tryHostname(): Promise<DiscoveryResult | null> {
  try {
    const res = await fetch("http://kona.local/kona-ping", {
      signal: AbortSignal.timeout(1500),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { device?: string }
    if (data?.device !== "kona") return null
    return { baseUrl: "http://kona.local", ip: "kona.local", via: "mdns" }
  } catch {
    return null
  }
}

export interface DiscoverOptions {
  mdnsTimeoutMs?: number
  scanTimeoutMs?: number
  subnetHint?: string
}

export async function discoverKona(opts: DiscoverOptions = {}): Promise<DiscoveryResult | null> {
  const mdnsTimeout = opts.mdnsTimeoutMs ?? 3500
  const scanTimeout = opts.scanTimeoutMs ?? 8000

  const hostnameResult = await Promise.race([
    tryHostname(),
    new Promise<null>((r) => setTimeout(() => r(null), 1800)),
  ])
  if (hostnameResult) return hostnameResult

  const mdnsResult = await tryMdns(mdnsTimeout)
  if (mdnsResult) return mdnsResult

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), scanTimeout)
  try {
    const subnets = opts.subnetHint
      ? [opts.subnetHint, ...COMMON_SUBNETS.filter((s) => s !== opts.subnetHint)]
      : COMMON_SUBNETS

    for (const subnet of subnets) {
      if (ctrl.signal.aborted) break
      const found = await scanSubnet(subnet, ctrl.signal).catch(() => null)
      if (found) {
        clearTimeout(timer)
        return found
      }
    }
  } finally {
    clearTimeout(timer)
  }

  return null
}

export const PING_TIMEOUT = PING_TIMEOUT_MS
