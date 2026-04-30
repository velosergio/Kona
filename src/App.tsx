import { useEffect, useState } from "react"
import { SplashScreen } from "@/components/splash-screen"
import { Home } from "@/pages/home"

export function App() {
  const [showSplash, setShowSplash] = useState(true)

  useEffect(() => {
    const previouslyShown = sessionStorage.getItem("kona-splash")
    if (previouslyShown === "1") {
      setShowSplash(false)
    }
  }, [])

  const handleSplashDone = () => {
    sessionStorage.setItem("kona-splash", "1")
    setShowSplash(false)
  }

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      {showSplash ? <SplashScreen onDone={handleSplashDone} /> : <Home />}
    </div>
  )
}
