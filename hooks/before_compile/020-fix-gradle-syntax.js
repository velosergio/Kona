/**
 * Hook before_compile que ejecuta dos acciones idempotentes sobre la
 * carpeta generada `platforms/android/`:
 *
 * 1. Reescribe `app/build.gradle` (regenerado por cordova-android en cada
 *    `cordova prepare`) usando la sintaxis "prop = value" exigida por Gradle
 *    8.14+. Elimina el WARNING:
 *      "Properties should be assigned using the 'propName = value' syntax."
 *
 * 2. Sincroniza los .java del plugin local `cordova-plugin-kona-vosk` a la
 *    carpeta `app/src/main/java/...` del build. Cordova solo copia esos
 *    sources cuando se INSTALA el plugin (`cordova plugin add`); ediciones
 *    posteriores no se replican via `cordova prepare`. Este sync garantiza
 *    que cualquier cambio en `plugins/cordova-plugin-kona-vosk/src/android/`
 *    quede reflejado en el build sin tener que reinstalar el plugin.
 */
const fs = require("node:fs")
const path = require("node:path")

const PROP_RULES = [
  ["versionCode"],
  ["applicationId"],
  ["minSdkVersion"],
  ["targetSdkVersion"],
  ["compileSdkVersion"],
  ["maxSdkVersion"],
  ["buildToolsVersion"],
  ["signingConfig"],
  ["sourceCompatibility"],
  ["targetCompatibility"],
]

function buildPropRegex(name) {
  // Captura indentacion + "name <valor>" donde <valor> NO empieza con '=' ni '('
  // y la linea no termina con '{' (asi no toca declaraciones de bloque).
  return new RegExp(
    `^([ \\t]*)${name}[ \\t]+(?![=(])([^\\r\\n{]+?)[ \\t]*$`,
    "gm"
  )
}

function migrateGradle(source) {
  let out = source
  for (const [name] of PROP_RULES) {
    out = out.replace(buildPropRegex(name), `$1${name} = $2`)
  }
  // flavorDimensions "default" -> flavorDimensions = ["default"]
  out = out.replace(
    /^([ \t]*)flavorDimensions[ \t]+("[^"\r\n]+")[ \t]*$/gm,
    '$1flavorDimensions = [$2]'
  )
  return out
}

function patchFile(filePath) {
  if (!fs.existsSync(filePath)) return false
  const before = fs.readFileSync(filePath, "utf8")
  const after = migrateGradle(before)
  if (before === after) return false
  fs.writeFileSync(filePath, after, "utf8")
  return true
}

function copyIfChanged(src, dst, root) {
  if (!fs.existsSync(src)) return false
  const srcBuf = fs.readFileSync(src)
  if (fs.existsSync(dst)) {
    const dstBuf = fs.readFileSync(dst)
    if (srcBuf.equals(dstBuf)) return false
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.writeFileSync(dst, srcBuf)
  console.log(
    `[hook] sync: ${path.relative(root, src)} -> ${path.relative(root, dst)}`
  )
  return true
}

function copyTreeIfChanged(srcDir, dstDir, root) {
  if (!fs.existsSync(srcDir)) return
  for (const entry of fs.readdirSync(srcDir)) {
    const src = path.join(srcDir, entry)
    const dst = path.join(dstDir, entry)
    const stat = fs.statSync(src)
    if (stat.isDirectory()) {
      copyTreeIfChanged(src, dst, root)
      continue
    }
    copyIfChanged(src, dst, root)
  }
}

function syncPluginAssets(root) {
  // Fuente canonica: la carpeta raiz del plugin local (la que se commitea).
  const canonicalRoot = path.join(
    root, "cordova-plugin-kona-vosk", "src", "android"
  )
  // Copia instalada que Cordova usa en `prepare`.
  const installedRoot = path.join(
    root, "plugins", "cordova-plugin-kona-vosk", "src", "android"
  )
  const javaTargetDir = path.join(
    root,
    "platforms", "android", "app", "src", "main", "java",
    "co", "areandina", "kona", "vosk"
  )
  const buildExtrasTarget = path.join(
    root, "platforms", "android",
    "cordova-plugin-kona-vosk", "kona-build-extras.gradle"
  )
  const canonicalWwwDir = path.join(root, "cordova-plugin-kona-vosk", "www")
  const installedWwwDir = path.join(root, "plugins", "cordova-plugin-kona-vosk", "www")
  const canonicalAssetsDir = path.join(canonicalRoot, "assets")
  const installedAssetsDir = path.join(installedRoot, "assets")
  const platformAssetsDir = path.join(
    root, "platforms", "android", "app", "src", "main", "assets"
  )

  if (!fs.existsSync(canonicalRoot)) return

  // Mantiene `plugins/` alineado con la fuente para que un `cordova plugin
  // remove + add` (o un clon nuevo) parta del estado correcto.
  for (const entry of fs.readdirSync(canonicalRoot)) {
    const src = path.join(canonicalRoot, entry)
    if (!fs.statSync(src).isFile()) continue
    if (fs.existsSync(installedRoot)) {
      copyIfChanged(src, path.join(installedRoot, entry), root)
    }
  }

  if (fs.existsSync(javaTargetDir)) {
    for (const entry of fs.readdirSync(canonicalRoot)) {
      if (!entry.endsWith(".java")) continue
      copyIfChanged(
        path.join(canonicalRoot, entry),
        path.join(javaTargetDir, entry),
        root
      )
    }
  }

  if (fs.existsSync(canonicalAssetsDir)) {
    if (fs.existsSync(installedRoot)) {
      copyTreeIfChanged(canonicalAssetsDir, installedAssetsDir, root)
    }
    if (fs.existsSync(platformAssetsDir)) {
      copyTreeIfChanged(canonicalAssetsDir, platformAssetsDir, root)
    }
  }

  if (fs.existsSync(canonicalWwwDir)) {
    if (fs.existsSync(installedRoot)) {
      copyTreeIfChanged(canonicalWwwDir, installedWwwDir, root)
    }
  }

  copyIfChanged(
    path.join(canonicalRoot, "build-extras.gradle"),
    buildExtrasTarget,
    root
  )
}

module.exports = function fixGradleSyntaxHook(context) {
  const root = context.opts.projectRoot
  console.log("[hook 020] fix-gradle-syntax: ejecutando")

  const gradleTargets = [
    path.join(root, "platforms", "android", "app", "build.gradle"),
  ]
  for (const t of gradleTargets) {
    if (patchFile(t)) {
      console.log(`[hook 020] migrado a 'prop = valor': ${path.relative(root, t)}`)
    }
  }

  syncPluginAssets(root)
}
