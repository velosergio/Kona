package co.areandina.kona.vosk;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import org.apache.cordova.CallbackContext;
import org.apache.cordova.CordovaPlugin;
import org.apache.cordova.PluginResult;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.vosk.LibVosk;
import org.vosk.LogLevel;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.RecognitionListener;
import org.vosk.android.SpeechService;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public class KonaVoskPlugin extends CordovaPlugin implements RecognitionListener {

    private static final String MODEL_ASSET = "vosk-model-small-es";
    private static final int MIC_REQ = 31021;
    private static final String PREFS_NAME = "kona_vosk";
    private static final String KEY_INSTALL_STATE = "install_state";
    private static final String STATE_NOT_INSTALLED = "not_installed";
    private static final String STATE_DOWNLOADING = "downloading";
    private static final String STATE_INSTALLED = "installed";
    private static final String STATE_FAILED = "failed";
    private static final String DEFAULT_MODEL_URL = "https://alphacephei.com/vosk/models/vosk-model-small-es-0.42.zip";

    private Model model;
    private Recognizer recognizer;
    private SpeechService speechService;

    private CallbackContext eventCallback;
    private CallbackContext pendingPermissionCallback;

    @Override
    protected void pluginInitialize() {
        super.pluginInitialize();
        LibVosk.setLogLevel(LogLevel.WARNINGS);
    }

    @Override
    public boolean execute(String action, JSONArray args, CallbackContext cb) {
        switch (action) {
            case "init":
                cordova.getThreadPool().execute(() -> initModel(cb));
                return true;
            case "getInstallState":
                cb.success(resolveInstallState());
                return true;
            case "installModel":
                cordova.getThreadPool().execute(() -> installModel(args, cb));
                return true;
            case "subscribe":
                this.eventCallback = cb;
                PluginResult ok = new PluginResult(PluginResult.Status.NO_RESULT);
                ok.setKeepCallback(true);
                cb.sendPluginResult(ok);
                return true;
            case "start":
                cordova.getThreadPool().execute(() -> startListening(args, cb));
                return true;
            case "stop":
                cordova.getThreadPool().execute(() -> stopListening(cb));
                return true;
            case "destroy":
                cordova.getThreadPool().execute(() -> destroyAll(cb));
                return true;
            case "requestMicPermission":
                requestMicPermission(cb);
                return true;
            default:
                return false;
        }
    }

    private void initModel(CallbackContext cb) {
        if (model != null) {
            cb.success("already-initialized");
            return;
        }
        try {
            File modelDir = getModelDir(cordova.getContext());
            if (!isModelInstalled(modelDir)) {
                cb.error("Model not installed. Call installModel() first.");
                return;
            }
            model = new Model(modelDir.getAbsolutePath());
            cb.success("ready");
        } catch (Exception e) {
            cb.error("Vosk model load error: " + e.getMessage());
        }
    }

    private void installModel(JSONArray args, CallbackContext cb) {
        String modelUrl = DEFAULT_MODEL_URL;
        boolean fallbackToAssets = true;
        JSONObject opts = args.optJSONObject(0);
        if (opts != null) {
            String candidate = opts.optString("url", "").trim();
            if (!candidate.isEmpty()) {
                modelUrl = candidate;
            }
            fallbackToAssets = opts.optBoolean("fallbackToAssets", true);
        }

        try {
            setInstallState(STATE_DOWNLOADING);
            sendEvent("install_state", STATE_DOWNLOADING);
            sendProgressEvent(1, "starting");

            closeSpeechResources();

            File installed;
            try {
                installed = downloadAndInstallModel(cordova.getContext(), modelUrl);
            } catch (Exception remoteErr) {
                if (!fallbackToAssets) throw remoteErr;
                sendProgressEvent(92, "fallback_assets");
                sendEvent("state", "download_failed_using_assets");
                installed = installModelFromAssets(cordova.getContext());
            }
            if (!isModelInstalled(installed)) {
                throw new IOException("Modelo invalido: faltan archivos esenciales");
            }

            setInstallState(STATE_INSTALLED);
            sendProgressEvent(100, "completed");
            sendEvent("install_state", STATE_INSTALLED);
            cb.success(installed.getAbsolutePath());
        } catch (Exception e) {
            setInstallState(STATE_FAILED);
            sendEvent("install_state", STATE_FAILED);
            cb.error("Model install error: " + e.getMessage());
        }
    }

    private File installModelFromAssets(Context context) throws IOException {
        File finalDir = getModelDir(context);
        if (finalDir.exists()) {
            deleteRecursively(finalDir);
        }
        if (!finalDir.mkdirs()) {
            throw new IOException("No se pudo crear carpeta final de modelo (assets)");
        }
        copyAssetDir(context.getAssets(), MODEL_ASSET, finalDir);
        if (!isModelInstalled(finalDir)) {
            throw new IOException("Assets invalidos: faltan archivos esenciales del modelo");
        }
        return finalDir;
    }

    private File downloadAndInstallModel(Context context, String modelUrl) throws IOException {
        File cacheDir = context.getCacheDir();
        File tmpZip = new File(cacheDir, "kona-vosk-model.zip");
        File tmpExtract = new File(cacheDir, "kona-vosk-extract");
        File finalDir = getModelDir(context);

        if (tmpZip.exists()) {
            deleteRecursively(tmpZip);
        }
        if (tmpExtract.exists()) {
            deleteRecursively(tmpExtract);
        }
        if (!tmpExtract.mkdirs()) {
            throw new IOException("No se pudo preparar carpeta temporal");
        }

        HttpURLConnection conn = null;
        try {
            URL url = new URL(modelUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(20000);
            conn.setRequestMethod("GET");
            conn.connect();

            int statusCode = conn.getResponseCode();
            if (statusCode < 200 || statusCode >= 300) {
                throw new IOException("HTTP " + statusCode + " al descargar modelo");
            }

            long totalBytes = conn.getContentLengthLong();
            long downloaded = 0L;
            int lastPercent = -1;

            try (InputStream rawIn = conn.getInputStream();
                 BufferedInputStream in = new BufferedInputStream(rawIn);
                 FileOutputStream out = new FileOutputStream(tmpZip)) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    downloaded += read;
                    if (totalBytes > 0) {
                        int downloadPercent = (int) ((downloaded * 100L) / totalBytes);
                        int mapped = 5 + (int) Math.round(downloadPercent * 0.75);
                        if (mapped != lastPercent) {
                            sendProgressEvent(mapped, "downloading");
                            lastPercent = mapped;
                        }
                    }
                }
            }
            sendProgressEvent(Math.max(lastPercent, 80), "extracting");

            extractZip(tmpZip, tmpExtract);
            sendProgressEvent(90, "verifying");

            File modelRoot = resolveExtractedModelRoot(tmpExtract);
            if (modelRoot == null) {
                throw new IOException("No se encontro carpeta del modelo en el ZIP");
            }
            if (!isModelInstalled(modelRoot)) {
                throw new IOException("El ZIP no contiene archivos esenciales del modelo");
            }

            if (finalDir.exists()) {
                deleteRecursively(finalDir);
            }
            if (!finalDir.mkdirs()) {
                throw new IOException("No se pudo crear carpeta final de modelo");
            }

            copyDirectoryContents(modelRoot, finalDir);
            sendProgressEvent(97, "finalizing");

            if (!isModelInstalled(finalDir)) {
                throw new IOException("Copia final invalida: faltan archivos esenciales");
            }
            return finalDir;
        } finally {
            if (conn != null) conn.disconnect();
            if (tmpZip.exists()) deleteRecursively(tmpZip);
            if (tmpExtract.exists()) deleteRecursively(tmpExtract);
        }
    }

    private File resolveExtractedModelRoot(File extractDir) {
        if (!extractDir.exists()) return null;
        return findDirContainingModelFiles(extractDir);
    }

    private File findDirContainingModelFiles(File dir) {
        if (isModelInstalled(dir)) return dir;

        File[] children = dir.listFiles();
        if (children == null || children.length == 0) return null;

        for (File child : children) {
            if (!child.isDirectory()) continue;
            File found = findDirContainingModelFiles(child);
            if (found != null) return found;
        }
        return null;
    }

    private void extractZip(File zipFile, File outputDir) throws IOException {
        boolean hasEntries = false;
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new java.io.FileInputStream(zipFile)))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                hasEntries = true;
                String name = entry.getName();
                File outFile = new File(outputDir, name);
                String outPath = outFile.getCanonicalPath();
                String rootPath = outputDir.getCanonicalPath() + File.separator;
                if (!outPath.startsWith(rootPath)) {
                    throw new IOException("Entrada ZIP insegura: " + name);
                }

                if (entry.isDirectory()) {
                    if (!outFile.exists() && !outFile.mkdirs()) {
                        throw new IOException("No se pudo crear directorio ZIP: " + outFile.getAbsolutePath());
                    }
                } else {
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists() && !parent.mkdirs()) {
                        throw new IOException("No se pudo crear carpeta padre: " + parent.getAbsolutePath());
                    }
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        byte[] buffer = new byte[8192];
                        int read;
                        while ((read = zis.read(buffer)) != -1) {
                            fos.write(buffer, 0, read);
                        }
                        fos.flush();
                    }
                }
                zis.closeEntry();
            }
        }
        if (!hasEntries) {
            throw new IOException("ZIP invalido o vacio (sin entradas)");
        }
    }

    private void copyAssetDir(AssetManager assets, String assetPath, File outDir) throws IOException {
        String[] entries = assets.list(assetPath);
        if (entries == null) entries = new String[0];

        if (entries.length == 0) {
            copyAssetFile(assets, assetPath, outDir);
            return;
        }

        for (String entry : entries) {
            String childAssetPath = assetPath + "/" + entry;
            String[] childEntries = assets.list(childAssetPath);
            File childOut = new File(outDir, entry);

            if (childEntries == null || childEntries.length == 0) {
                copyAssetFile(assets, childAssetPath, childOut);
            } else {
                if (!childOut.exists() && !childOut.mkdirs()) {
                    throw new IOException("No se pudo crear carpeta: " + childOut.getAbsolutePath());
                }
                copyAssetDir(assets, childAssetPath, childOut);
            }
        }
    }

    private void copyAssetFile(AssetManager assets, String assetPath, File outFile) throws IOException {
        File parent = outFile.getParentFile();
        if (parent != null && !parent.exists() && !parent.mkdirs()) {
            throw new IOException("No se pudo crear carpeta padre: " + parent.getAbsolutePath());
        }

        try (InputStream in = assets.open(assetPath);
             FileOutputStream out = new FileOutputStream(outFile)) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }
            out.flush();
        }
    }

    private void copyDirectoryContents(File sourceDir, File targetDir) throws IOException {
        File[] entries = sourceDir.listFiles();
        if (entries == null) return;
        for (File entry : entries) {
            File target = new File(targetDir, entry.getName());
            if (entry.isDirectory()) {
                if (!target.exists() && !target.mkdirs()) {
                    throw new IOException("No se pudo crear directorio: " + target.getAbsolutePath());
                }
                copyDirectoryContents(entry, target);
            } else {
                copyFile(entry, target);
            }
        }
    }

    private void copyFile(File source, File target) throws IOException {
        File parent = target.getParentFile();
        if (parent != null && !parent.exists() && !parent.mkdirs()) {
            throw new IOException("No se pudo crear carpeta destino: " + parent.getAbsolutePath());
        }
        try (InputStream in = new java.io.FileInputStream(source);
             FileOutputStream out = new FileOutputStream(target)) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }
            out.flush();
        }
    }

    private void deleteRecursively(File file) throws IOException {
        if (!file.exists()) return;
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursively(child);
                }
            }
        }
        if (!file.delete()) {
            throw new IOException("No se pudo eliminar: " + file.getAbsolutePath());
        }
    }

    private void startListening(JSONArray args, CallbackContext cb) {
        if (model == null) {
            cb.error("Model not initialized. Call init() first.");
            return;
        }
        if (!hasMicPermission()) {
            cb.error("Microphone permission not granted");
            return;
        }
        try {
            JSONObject opts = args.optJSONObject(0);
            JSONArray grammar = opts != null ? opts.optJSONArray("grammar") : null;

            if (recognizer != null) {
                recognizer.close();
                recognizer = null;
            }

            if (grammar != null && grammar.length() > 0) {
                recognizer = new Recognizer(model, 16000.0f, grammar.toString());
            } else {
                recognizer = new Recognizer(model, 16000.0f);
            }

            if (speechService != null) {
                speechService.stop();
                speechService.shutdown();
                speechService = null;
            }
            speechService = new SpeechService(recognizer, 16000.0f);
            speechService.startListening(this);

            sendEvent("state", "listening");
            cb.success("listening");
        } catch (IOException e) {
            cb.error("Cannot start recognizer: " + e.getMessage());
        } catch (Exception e) {
            cb.error("Unknown error: " + e.getMessage());
        }
    }

    private void stopListening(CallbackContext cb) {
        try {
            if (speechService != null) {
                speechService.stop();
            }
            sendEvent("state", "idle");
            cb.success("stopped");
        } catch (Exception e) {
            cb.error(e.getMessage());
        }
    }

    private void destroyAll(CallbackContext cb) {
        try {
            closeSpeechResources();
            cb.success("destroyed");
        } catch (Exception e) {
            cb.error(e.getMessage());
        }
    }

    private boolean hasMicPermission() {
        return ContextCompat.checkSelfPermission(
            cordova.getContext(), Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestMicPermission(CallbackContext cb) {
        if (hasMicPermission()) {
            cb.success("granted");
            return;
        }
        pendingPermissionCallback = cb;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            ActivityCompat.requestPermissions(
                cordova.getActivity(),
                new String[]{Manifest.permission.RECORD_AUDIO},
                MIC_REQ
            );
        } else {
            cb.success("granted");
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) throws JSONException {
        if (requestCode != MIC_REQ || pendingPermissionCallback == null) return;
        boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (granted) {
            pendingPermissionCallback.success("granted");
        } else {
            pendingPermissionCallback.error("denied");
        }
        pendingPermissionCallback = null;
    }

    private void sendEvent(String type, Object payload) {
        if (eventCallback == null) return;
        try {
            JSONObject obj = new JSONObject();
            obj.put("type", type);
            if (payload instanceof String) {
                obj.put("value", payload);
            } else if (payload instanceof JSONObject) {
                obj.put("value", payload);
            } else if (payload != null) {
                obj.put("value", String.valueOf(payload));
            }
            PluginResult res = new PluginResult(PluginResult.Status.OK, obj);
            res.setKeepCallback(true);
            eventCallback.sendPluginResult(res);
        } catch (JSONException e) {
            // ignore
        }
    }

    private void sendProgressEvent(int progress, String stage) {
        JSONObject payload = new JSONObject();
        try {
            payload.put("progress", Math.max(0, Math.min(100, progress)));
            payload.put("stage", stage);
        } catch (JSONException ignored) {
            return;
        }
        sendEvent("progress", payload);
    }

    private File getModelDir(Context context) {
        return new File(new File(context.getFilesDir(), "models"), MODEL_ASSET);
    }

    private boolean isModelInstalled(File modelDir) {
        File conf = new File(modelDir, "conf/model.conf");
        File acoustic = new File(modelDir, "am/final.mdl");
        File graph = new File(modelDir, "graph/HCLr.fst");
        return conf.exists() && acoustic.exists() && graph.exists();
    }

    private SharedPreferences prefs() {
        return cordova.getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private String resolveInstallState() {
        File modelDir = getModelDir(cordova.getContext());
        if (isModelInstalled(modelDir)) {
            setInstallState(STATE_INSTALLED);
            return STATE_INSTALLED;
        }
        String persisted = prefs().getString(KEY_INSTALL_STATE, STATE_NOT_INSTALLED);
        if (STATE_DOWNLOADING.equals(persisted)) {
            setInstallState(STATE_NOT_INSTALLED);
            return STATE_NOT_INSTALLED;
        }
        if (STATE_INSTALLED.equals(persisted)) {
            setInstallState(STATE_NOT_INSTALLED);
            return STATE_NOT_INSTALLED;
        }
        return persisted;
    }

    private void setInstallState(String value) {
        prefs().edit().putString(KEY_INSTALL_STATE, value).apply();
    }

    private void closeSpeechResources() {
        if (speechService != null) {
            speechService.stop();
            speechService.shutdown();
            speechService = null;
        }
        if (recognizer != null) {
            recognizer.close();
            recognizer = null;
        }
        if (model != null) {
            model.close();
            model = null;
        }
    }

    private void sendVoiceResult(String type, String json) {
        if (eventCallback == null) return;
        try {
            JSONObject obj = new JSONObject();
            obj.put("type", type);
            obj.put("raw", json);
            JSONObject parsed = new JSONObject(json);
            if (parsed.has("text")) obj.put("text", parsed.getString("text"));
            if (parsed.has("partial")) obj.put("text", parsed.getString("partial"));
            PluginResult res = new PluginResult(PluginResult.Status.OK, obj);
            res.setKeepCallback(true);
            eventCallback.sendPluginResult(res);
        } catch (JSONException e) {
            // ignore
        }
    }

    @Override
    public void onPartialResult(String hypothesis) {
        sendVoiceResult("partial", hypothesis);
    }

    @Override
    public void onResult(String hypothesis) {
        sendVoiceResult("result", hypothesis);
    }

    @Override
    public void onFinalResult(String hypothesis) {
        sendVoiceResult("result", hypothesis);
        sendEvent("state", "idle");
    }

    @Override
    public void onError(Exception e) {
        sendEvent("error", e.getMessage());
    }

    @Override
    public void onTimeout() {
        sendEvent("state", "idle");
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        closeSpeechResources();
    }
}
