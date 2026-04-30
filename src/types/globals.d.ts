declare global {
  interface Window {
    KonaVosk?: unknown
    cordova?: {
      plugins?: Record<string, unknown>
    } & Record<string, unknown>
  }
}

export {}
