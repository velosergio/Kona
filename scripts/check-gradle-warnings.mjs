// Lee el problems-report.html que genera Gradle 8.14 y clasifica los avisos en
// "propios" (codigo de este repo) vs "upstream" (AGP / CordovaLib / plugins de
// node_modules). Sale con codigo 1 si quedan diagnosticos propios pendientes.
//
// Uso:
//   node scripts/check-gradle-warnings.mjs           -> falla solo si hay propios
//   node scripts/check-gradle-warnings.mjs --strict  -> falla tambien con upstream
//   node scripts/check-gradle-warnings.mjs --json    -> imprime JSON crudo

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const REPORT = path.resolve(
  process.cwd(),
  "platforms/android/build/reports/problems/problems-report.html"
);

const STRICT = process.argv.includes("--strict");
const AS_JSON = process.argv.includes("--json");

function fail(msg) {
  console.error(msg);
  process.exit(2);
}

if (!fs.existsSync(REPORT)) {
  fail(
    `No existe ${REPORT}.\nEjecuta primero: npm run build && cordova build android`
  );
}

const html = fs.readFileSync(REPORT, "utf8");
const start = html.indexOf('{"diagnostics"');
if (start === -1) fail("No se encontro el bloque {diagnostics} en el HTML.");

function extractBalancedJson(s, braceStart) {
  let depth = 0;
  const len = s.length;
  if (s[braceStart] !== "{") throw new Error("expected { at braceStart");
  for (let i = braceStart; i < len; i++) {
    const c = s[i];
    if (c === '"') {
      i++;
      while (i < len) {
        if (s[i] === "\\") {
          i += 2;
          continue;
        }
        if (s[i] === '"') break;
        i++;
      }
      continue;
    }
    if (c === "{") depth++;
    if (c === "}") {
      depth--;
      if (depth === 0) return s.slice(braceStart, i + 1);
    }
  }
  throw new Error("unbalanced json in report");
}

const data = JSON.parse(extractBalancedJson(html, start));
const diags = Array.isArray(data.diagnostics) ? data.diagnostics : [];

const UPSTREAM_PLUGIN_IDS = new Set([
  "com.android.internal.application",
  "com.android.application",
  "com.android.library",
  "org.jetbrains.kotlin.android",
]);

// Paths Java de plugins Cordova de terceros que cordova-android copia bajo
// platforms/android/app/src/main/java/. Son upstream para nosotros: se
// actualizan cuando publican nueva version del plugin en npm.
const THIRD_PARTY_JAVA_PREFIXES = [
  "/com/android/plugins/", // cordova-plugin-android-permissions
  "/net/becvert/cordova/", // cordova-plugin-zeroconf
  "/org/apache/cordova/", // CordovaLib
];

const OWN_JAVA_PREFIXES = [
  "/co/areandina/kona/", // este repo
];

function classifyOrigin(d) {
  const locs = d.locations ?? [];
  for (const loc of locs) {
    if (loc.pluginId && UPSTREAM_PLUGIN_IDS.has(loc.pluginId)) {
      return { kind: "upstream", reason: `plugin ${loc.pluginId}` };
    }
    if (loc.path) {
      const p = loc.path.replace(/\\/g, "/").toLowerCase();
      if (p.includes("/platforms/android/cordovalib/")) {
        return { kind: "upstream", reason: "CordovaLib" };
      }
      if (p.includes("/node_modules/cordova-android/")) {
        return { kind: "upstream", reason: "node_modules/cordova-android" };
      }
      if (p.includes("/node_modules/")) {
        return { kind: "upstream", reason: "node_modules" };
      }
      for (const prefix of OWN_JAVA_PREFIXES) {
        if (p.includes(prefix.toLowerCase())) {
          return { kind: "own", reason: loc.path };
        }
      }
      for (const prefix of THIRD_PARTY_JAVA_PREFIXES) {
        if (p.includes(prefix.toLowerCase())) {
          return { kind: "upstream", reason: `cordova plugin ${prefix}` };
        }
      }
      return { kind: "own", reason: loc.path };
    }
  }
  return { kind: "unknown", reason: "" };
}

const buckets = { own: [], upstream: [], unknown: [] };
for (const d of diags) {
  const origin = classifyOrigin(d);
  buckets[origin.kind].push({ d, origin });
}

if (AS_JSON) {
  console.log(JSON.stringify({ buckets, total: diags.length }, null, 2));
  process.exit(buckets.own.length > 0 ? 1 : 0);
}

function row(idx, sev, msg, extra) {
  const m = (msg || "").replace(/\s+/g, " ").trim();
  const trimmed = m.length > 90 ? `${m.slice(0, 87)}...` : m;
  console.log(
    `  ${String(idx).padStart(2)}. [${sev.padEnd(7)}] ${trimmed}${extra ? `  -> ${extra}` : ""}`
  );
}

console.log(`Reporte: ${path.relative(process.cwd(), REPORT)}`);
console.log(`Diagnosticos totales: ${diags.length}`);

function printGroup(title, items) {
  console.log(`\n${title} (${items.length})`);
  if (items.length === 0) {
    console.log("  ninguno.");
    return;
  }
  items.forEach(({ d, origin }, i) => {
    const text =
      d.problem?.[0]?.text ||
      d.contextualLabel ||
      d.problemDetails?.[0]?.text ||
      "(sin texto)";
    row(i + 1, d.severity || "?", text, origin.reason);
  });
}

printGroup("Propios (codigo del repo, deben quedar en 0)", buckets.own);
printGroup("Upstream (AGP / CordovaLib / node_modules, informativo)", buckets.upstream);
printGroup("Sin localizacion explicita", buckets.unknown);

const ownCount = buckets.own.length;
const upCount = buckets.upstream.length + buckets.unknown.length;

console.log(
  `\nResumen -> propios: ${ownCount} | upstream: ${buckets.upstream.length} | sin origen: ${buckets.unknown.length}`
);

if (ownCount > 0) {
  console.error(
    `\nFAIL: hay ${ownCount} diagnostico(s) en codigo propio que deben corregirse.`
  );
  process.exit(1);
}

if (STRICT && upCount > 0) {
  console.error(
    `\nSTRICT FAIL: quedan ${upCount} avisos upstream / sin origen y --strict esta activo.`
  );
  process.exit(1);
}

console.log("\nOK: sin diagnosticos propios pendientes.");
process.exit(0);
