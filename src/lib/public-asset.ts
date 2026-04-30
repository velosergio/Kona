/**
 * Rutas a archivos de /public. En Cordova (file://) una ruta absoluta "/foo"
 * no resuelve al bundle; hay que usar base relativa (import.meta.env.BASE_URL).
 */
export function publicAsset(file: string): string {
  const name = file.replace(/^\//, "")
  const base = import.meta.env.BASE_URL ?? "./"
  return base.endsWith("/") ? `${base}${name}` : `${base}/${name}`
}
