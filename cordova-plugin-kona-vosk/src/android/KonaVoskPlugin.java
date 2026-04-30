package co.areandina.kona.vosk;

import android.Manifest;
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
import org.vosk.android.StorageService;

import java.io.IOException;

public class KonaVoskPlugin extends CordovaPlugin implements RecognitionListener {

    private static final String MODEL_ASSET = "vosk-model-small-es";
    private static final int MIC_REQ = 31021;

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
        StorageService.unpack(
            cordova.getContext(),
            MODEL_ASSET,
            "models",
            (m) -> {
                model = m;
                cb.success("ready");
            },
            (e) -> cb.error("Vosk model load error: " + e.getMessage())
        );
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
        if (speechService != null) {
            speechService.stop();
            speechService.shutdown();
        }
        if (recognizer != null) recognizer.close();
        if (model != null) model.close();
    }
}
