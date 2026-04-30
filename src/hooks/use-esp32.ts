import { useCallback, useEffect, useMemo, useRef } from "react"
import { Esp32Client } from "@/lib/network/esp32-client"
import { useKonaStore } from "@/lib/store"

export function useEsp32() {
  const baseUrl = useKonaStore((s) => s.baseUrl)
  const setStatus = useKonaStore((s) => s.setStatus)
  const setConnection = useKonaStore((s) => s.setConnection)
  const setError = useKonaStore((s) => s.setError)
  const status = useKonaStore((s) => s.status)
  const connection = useKonaStore((s) => s.connection)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const client = useMemo(() => (baseUrl ? new Esp32Client(baseUrl) : null), [baseUrl])

  const refreshStatus = useCallback(async () => {
    if (!client) return
    try {
      const data = await client.status()
      setStatus(data)
      setConnection("connected")
      setError(null)
    } catch (e) {
      setConnection("disconnected")
      setError(String(e))
    }
  }, [client, setStatus, setConnection, setError])

  useEffect(() => {
    if (!client) return
    refreshStatus()
    pollRef.current = setInterval(refreshStatus, 5000)
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [client, refreshStatus])

  const setLevel = useCallback(
    async (level: number) => {
      if (!client) return
      try {
        const data = await client.setLevel(level)
        setStatus(data)
      } catch (e) {
        setError(String(e))
      }
    },
    [client, setStatus, setError],
  )

  const setPump = useCallback(
    async (id: number, on: boolean) => {
      if (!client) return
      try {
        const data = await client.setPump(id, on)
        setStatus(data)
      } catch (e) {
        setError(String(e))
      }
    },
    [client, setStatus, setError],
  )

  const allOff = useCallback(async () => {
    if (!client) return
    try {
      const data = await client.allOff()
      setStatus(data)
    } catch (e) {
      setError(String(e))
    }
  }, [client, setStatus, setError])

  return {
    client,
    status,
    connection,
    refreshStatus,
    setLevel,
    setPump,
    allOff,
  }
}
