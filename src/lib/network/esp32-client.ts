export interface DeviceStatus {
  level: number
  pumps: boolean[]
  device?: string
  version?: number
}

export interface PingResponse {
  device: string
  version: number
}

export class Esp32Client {
  private baseUrl: string
  private timeoutMs: number

  constructor(baseUrl: string, timeoutMs = 2500) {
    this.baseUrl = baseUrl.replace(/\/+$/, "")
    this.timeoutMs = timeoutMs
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url.replace(/\/+$/, "")
  }

  getBaseUrl(): string {
    return this.baseUrl
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), this.timeoutMs)
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        signal: ctrl.signal,
        headers: {
          "Content-Type": "application/json",
          ...(init.headers || {}),
        },
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const text = await res.text()
      return text ? (JSON.parse(text) as T) : (undefined as T)
    } finally {
      clearTimeout(t)
    }
  }

  ping(): Promise<PingResponse> {
    return this.request<PingResponse>("/kona-ping")
  }

  status(): Promise<DeviceStatus> {
    return this.request<DeviceStatus>("/status")
  }

  setLevel(level: number): Promise<DeviceStatus> {
    return this.request<DeviceStatus>("/set", {
      method: "POST",
      body: JSON.stringify({ level }),
    })
  }

  setPump(id: number, on: boolean): Promise<DeviceStatus> {
    return this.request<DeviceStatus>("/pump", {
      method: "POST",
      body: JSON.stringify({ id, on }),
    })
  }

  allOff(): Promise<DeviceStatus> {
    return this.request<DeviceStatus>("/off", { method: "POST" })
  }
}
