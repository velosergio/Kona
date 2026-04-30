import { AnimatePresence, motion } from "framer-motion"
import { useEffect, useState } from "react"
import { publicAsset } from "@/lib/public-asset"

export interface SplashScreenProps {
  onDone: () => void
  konaSrc?: string
  areandinaSrc?: string
  konaDuration?: number
  areandinaDuration?: number
  fadeDuration?: number
}

type Phase = "kona" | "areandina" | "done"

export function SplashScreen({
  onDone,
  konaSrc = publicAsset("kona.svg"),
  areandinaSrc = publicAsset("areandina.svg"),
  konaDuration = 1400,
  areandinaDuration = 1400,
  fadeDuration = 700,
}: SplashScreenProps) {
  const [phase, setPhase] = useState<Phase>("kona")

  useEffect(() => {
    const t1 = setTimeout(() => setPhase("areandina"), konaDuration)
    const t2 = setTimeout(() => setPhase("done"), konaDuration + areandinaDuration + fadeDuration)
    const t3 = setTimeout(onDone, konaDuration + areandinaDuration + fadeDuration + 200)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
    }
  }, [konaDuration, areandinaDuration, fadeDuration, onDone])

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-white">
      <AnimatePresence mode="wait">
        {phase === "kona" && (
          <motion.img
            key="kona"
            src={konaSrc}
            alt="Kona"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.02 }}
            transition={{ duration: fadeDuration / 1000, ease: "easeInOut" }}
            className="w-[68%] max-w-md select-none"
            draggable={false}
          />
        )}
        {phase === "areandina" && (
          <motion.img
            key="areandina"
            src={areandinaSrc}
            alt="Areandina"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.02 }}
            transition={{ duration: fadeDuration / 1000, ease: "easeInOut" }}
            className="w-[78%] max-w-lg select-none"
            draggable={false}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
