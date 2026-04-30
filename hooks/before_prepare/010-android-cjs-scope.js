/**
 * La raiz del repo usa "type": "module" (Vite). Cordova genera
 * platforms/android/cordova/Api.js como CommonJS. Sin un package.json
 * intermedio, Node trata Api.js como ESM y falla (module is not defined).
 *
 * Este hook corre antes de que Cordova cargue la API de Android.
 */
const fs = require("node:fs")
const path = require("node:path")

module.exports = function androidCjsScopeHook(context) {
  const root = context.opts.projectRoot
  const androidDir = path.join(root, "platforms", "android")
  if (!fs.existsSync(androidDir)) return

  const pkgPath = path.join(androidDir, "package.json")
  const payload = {
    name: "kona-cordova-android-scope",
    private: true,
    type: "commonjs",
    description:
      "Scope CommonJS para Cordova Android cuando la raiz del proyecto usa type: module (Vite).",
  }

  fs.writeFileSync(pkgPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8")
}
