import debugConfig from "@/config/voice-debug.json"

export function isVoiceDebugEnabled(): boolean {
  return Boolean((debugConfig as { enabled?: boolean }).enabled)
}
