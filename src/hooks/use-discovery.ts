import { useCallback, useEffect, useRef } from "react"
import { discoverKona } from "@/lib/network/discovery"
import { useKonaStore } from "@/lib/store"

export function useDiscovery(autoStart = true) {
  const setEndpoint = useKonaStore((s) => s.setEndpoint)
  const setConnection = useKonaStore((s) => s.setConnection)
  const setError = useKonaStore((s) => s.setError)
  const isRunning = useRef(false)

  const search = useCallback(async () => {
    if (isRunning.current) return
    isRunning.current = true
    setConnection("searching")
    setError(null)
    try {
      const result = await discoverKona({})
      if (result) {
        setEndpoint(result.baseUrl, result.ip, result.via)
        setConnection("connected")
      } else {
        setConnection("disconnected")
        setError(
          "No se encontro la ESP32. Verifica que tu hotspot 'Kona' este activo y la ESP32 conectada.",
        )
      }
    } catch (e) {
      setConnection("error")
      setError(String(e))
    } finally {
      isRunning.current = false
    }
  }, [setConnection, setEndpoint, setError])

  useEffect(() => {
    if (autoStart) search()
  }, [autoStart, search])

  return { search }
}
