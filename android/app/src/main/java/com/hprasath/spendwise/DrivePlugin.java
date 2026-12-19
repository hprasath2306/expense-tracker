package com.hprasath.spendwise;

import android.content.SharedPreferences;
import android.util.AtomicFile;
import androidx.activity.result.*;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.json.JSONObject;

@CapacitorPlugin(name="SpendWiseDrive")
public class DrivePlugin extends Plugin {
    private PluginCall verification;
    private ActivityResultLauncher<android.content.Intent> unlock;
    private PluginCall login;
    private PluginCall export;
    private ActivityResultLauncher<String> picker;
    private ActivityResultLauncher<IntentSenderRequest> launcher;

    @Override public void load() {
        unlock = bridge.registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            PluginCall call = verification;
            verification = null;
            if (call == null) return;
            if (result.getResultCode() == android.app.Activity.RESULT_OK) call.resolve();
            else call.reject("Phone verification cancelled.");
        });
        picker = bridge.registerForActivityResult(new ActivityResultContracts.CreateDocument("application/octet-stream"),
            uri -> {
                PluginCall call = export;
                export = null;
                if (call == null) return;
                if (uri == null) { call.reject("File save cancelled."); return; }
                bridge.execute(() -> {
                    try (OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
                        out.write(call.getString("contents").getBytes(StandardCharsets.UTF_8));
                    } catch (Exception e) { call.reject("Unable to save the backup file."); return; }
                    call.resolve();
                });
            });
        launcher = bridge.registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(),
            result -> {
                PluginCall call = login;
                if (call == null) return;
                login = null;
                try {
                    finish(call, Identity.getAuthorizationClient(getActivity())
                        .getAuthorizationResultFromIntent(result.getData()));
                } catch (Exception e) { call.reject("Google Drive connection cancelled."); }
            });
    }

    @PluginMethod public void saveFile(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (export != null) { call.reject("A file is already being saved."); return; }
            export = call;
            picker.launch(call.getString("name"));
        });
    }

    @PluginMethod public void connect(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (login != null) { call.reject("Google is already open."); return; }
            login = call;
            Identity.getAuthorizationClient(getActivity()).authorize(DriveApi.request(""))
                .addOnSuccessListener(result -> {
                    if (result.hasResolution()) {
                        launcher.launch(new IntentSenderRequest.Builder(result.getPendingIntent()).build());
                    } else {
                        login = null;
                        finish(call, result);
                    }
                }).addOnFailureListener(e -> {
                    login = null;
                    call.reject("Could not connect. Check your Google account and try again.");
                });
        });
    }

    private void finish(PluginCall call, AuthorizationResult result) {
        bridge.execute(() -> {
            try {
                JSONObject user = new DriveApi(result.getAccessToken()).user();
                String owner = user.getString("permissionId");
                String email = user.optString("emailAddress", "");
                synchronized (BackupWorker.STATE) {
                    SharedPreferences p = BackupWorker.prefs(getContext());
                    if (!owner.equals(p.getString("owner", owner))) {
                        call.reject("Choose the same Google account or turn off backups first.");
                        return;
                    }
                    if (!p.edit().putString("owner", owner).putString("email", email)
                        .putString("session", UUID.randomUUID().toString()).remove("error").commit())
                        throw new IOException();
                }
                status(call);
            } catch (Exception e) { call.reject("Could not verify Google Drive access."); }
        });
    }

    @PluginMethod public void status(PluginCall call) {
        SharedPreferences p = BackupWorker.prefs(getContext());
        JSObject out = new JSObject();
        out.put("scheduled", p.getBoolean("scheduled",false));
        out.put("connected", p.contains("session"));
        out.put("email", p.getString("email", ""));
        out.put("last", p.getLong("last", 0));
        out.put("error", p.getString("error", ""));
        out.put("revision", p.getString("revision", ""));
        out.put("uploaded", p.getString("uploaded", ""));
        out.put("mode", p.getString("mode","daily"));
        out.put("time", p.getString("time","06:00"));
        out.put("smart", p.getBoolean("smart",false));
        out.put("hasCount", p.contains("count"));
        out.put("paused", p.getBoolean("paused",false));
        out.put("cleanupError", p.getBoolean("cleanupError",false));
        call.resolve(out);
    }

    // Forget cleanup eligibility without touching any Drive files.
    private static SharedPreferences.Editor protect(SharedPreferences.Editor edit) {
        return edit.remove("copies").remove("cleanupError").putString("batch", UUID.randomUUID().toString());
    }

    @PluginMethod public void configure(PluginCall call) {
        String mode = call.getString("mode", ""), time = call.getString("time", "");
        boolean smart = call.getBoolean("smart", false) && !"manual".equals(mode);
        if (!Retention.MODES.contains(mode) || !time.matches("([01][0-9]|2[0-3]):[0-5][0-9]")) {
            call.reject("Choose a backup frequency and time."); return;
        }
        synchronized (BackupWorker.STATE) {
            SharedPreferences p = BackupWorker.prefs(getContext());
            if (!p.contains("session")) { call.reject("Connect Google Drive first."); return; }
            var edit = p.edit().putBoolean("scheduled",!mode.equals("manual")).putString("mode",mode).putString("time",time).putBoolean("smart",smart);
            if (smart != p.getBoolean("smart",false)) protect(edit);
            if (!edit.commit()) { call.reject("Could not save backup settings."); return; }
            BackupWorker.reschedule(getContext());
        }
        status(call);
    }

    @PluginMethod public void protectRestore(PluginCall call) {
        synchronized (BackupWorker.STATE) {
            SharedPreferences p = BackupWorker.prefs(getContext());
            if (p.contains("session") && !protect(p.edit()).commit()) {
                call.reject("Could not protect existing backups."); return;
            }
        }
        call.resolve();
    }

    @PluginMethod public void history(PluginCall call) { readDrive(call, false); }
    @PluginMethod public void download(PluginCall call) { readDrive(call, true); }

    private void readDrive(PluginCall call, boolean download) {
        bridge.execute(() -> {
            try {
                SharedPreferences p = BackupWorker.prefs(getContext());
                String session = p.getString("session","");
                if (session.isEmpty()) throw new SecurityException();
                DriveApi drive = BackupWorker.authorize(getContext(), p);
                JSObject out = new JSObject();
                if (download) {
                    synchronized (BackupWorker.UPLOAD) {
                        String id = call.getString("id");
                        String contents = drive.download(id);
                        if (!"spendwise-encrypted".equals(new JSONObject(contents).getString("app")))
                            throw new IOException();
                        out.put("contents", contents);
                    }
                } else {
                    JSArray files = new JSArray();
                    for (JSONObject file : drive.history().values())
                        files.put(new JSONObject().put("id", file.getString("id")).put("date", file.getString("createdTime")));
                    out.put("files", files);
                }
                if (!session.equals(p.getString("session",""))) throw new SecurityException();
                call.resolve(out);
            } catch (SecurityException e) {
                BackupWorker.prefs(getContext()).edit().putString("error","Reconnect Google Drive to resume backups.").apply();
                call.reject("Reconnect Google Drive and try again.");
            }
              catch (Exception e) { call.reject("Could not read the backup. Check your connection or choose a downloaded file."); }
        });
    }


    @PluginMethod public void verifyDevice(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (verification != null) { call.reject("Verification already started."); return; }
            try {
                var manager = getContext().getSystemService(android.app.KeyguardManager.class);
                if (!manager.isDeviceSecure()) {
                    call.reject("Set up a phone screen lock first."); return;
                }
                var intent = manager.createConfirmDeviceCredentialIntent("SpendHush", "Confirm your screen lock to reset your backup password.");
                if (intent == null) { call.reject("Screen lock unavailable."); return; }
                verification = call;
                unlock.launch(intent);
            } catch (RuntimeException e) {
                verification = null;
                call.reject("Could not verify your phone screen lock.");
            }
        });
    }

    @PluginMethod public void pendingBackup(PluginCall call) {
        synchronized (BackupWorker.STATE) {
            try {
                byte[] bytes = BackupWorker.pending(getContext()).readFully();
                if (!DriveApi.digest(bytes).equals(BackupWorker.prefs(getContext()).getString("hash","")))
                    throw new IOException();
                JSObject out = new JSObject();
                out.put("contents", new String(bytes, StandardCharsets.UTF_8));
                call.resolve(out);
            } catch (Exception e) { call.reject("Cannot check your old password. Use Forgot password to verify your phone."); }
        }
    }

    private static void checkBox(JSONObject box) throws Exception {
        for (String field : new String[]{"salt","iv","ciphertext"}) {
            if (!(box.get(field) instanceof String) || box.getString(field).isEmpty()) throw new IOException();
        }
    }

    private static JSONObject validate(String encrypted) throws Exception {
        JSONObject box = new JSONObject(encrypted);
        if (!"spendwise-encrypted".equals(box.getString("app"))) throw new IOException();
        checkBox(box);
        if (box.getInt("version") == 2 && box.length() == 7) {
            for (String name : new String[]{"passwordBox","recoveryBox"}) {
                JSONObject wrapper = box.getJSONObject(name);
                if (wrapper.length() != 3) throw new IOException();
                checkBox(wrapper);
            }
        } else if (box.getInt("version") != 1 || box.length() != 5) throw new IOException();
        return box;
    }

    // Make a separate verified copy before switching keys. Keep the previous
    // staged file intact so a failed or interrupted switch can still use it.
    @PluginMethod public void verifyMigration(PluginCall call) {
        bridge.execute(() -> {
            synchronized (BackupWorker.UPLOAD) {
                try {
                    String encrypted = call.getString("encrypted");
                    if (validate(encrypted).getInt("version") != 2) throw new IOException();
                    int count = call.getInt("count",0);
                    SharedPreferences p = BackupWorker.prefs(getContext());
                    String session = p.getString("session","");
                    String batch = p.getString("batch","");
                    if (session.isEmpty() || count <= 0 || p.getBoolean("paused",false) ||
                        Retention.risky(Math.max(p.getInt("verifiedCount",0),p.getInt("count",0)),count))
                        throw new IOException();
                    DriveApi api = BackupWorker.authorize(getContext(),p);
                    if (!session.equals(p.getString("session",""))) throw new IOException();
                    api.upload(encrypted.getBytes(StandardCharsets.UTF_8));
                    synchronized (BackupWorker.STATE) {
                        if (!session.equals(p.getString("session","")) || !batch.equals(p.getString("batch",""))
                            || p.getBoolean("paused",false)) throw new IOException();
                        var edit = protect(p.edit()).putLong("last",System.currentTimeMillis())
                            .putInt("verifiedCount",count).remove("error");
                        // Suppress a stale queued upload. The next edit stages a fresh snapshot.
                        edit.putString("uploaded",p.getString("revision","")).remove("requested");
                        if (!edit.commit()) throw new IOException();
                    }
                    call.resolve();
                } catch (Exception e) { call.reject("Password unchanged. Could not verify the new Drive backup. Check your connection and Drive settings, then retry."); }
            }
        });
    }

    @PluginMethod public void stage(PluginCall call) {
        try {
            synchronized (BackupWorker.STATE) {
                SharedPreferences p = BackupWorker.prefs(getContext());
                if (!p.contains("session")) throw new IOException();
                String revision = call.getString("revision");
                String encrypted = call.getString("encrypted");
                int count = call.getInt("count", -1);
                boolean resume = call.getBoolean("resume", false);
                if (!resume && (p.getBoolean("paused",false) ||
                        Retention.risky(Math.max(p.getInt("verifiedCount",0),p.getInt("count",0)),count))) {
                    if (!protect(p.edit()).putBoolean("paused",true).commit()) throw new IOException();
                    call.resolve();
                    return;
                }
                if (count == 0) { call.resolve(); return; }
                if (count < 0 || revision == null || encrypted == null) throw new IOException();
                JSONObject box = validate(encrypted);
                byte[] bytes = encrypted.getBytes(StandardCharsets.UTF_8);
                AtomicFile file = BackupWorker.pending(getContext());
                FileOutputStream stream = file.startWrite();
                try {
                    stream.write(bytes);
                    file.finishWrite(stream);
                } catch (IOException e) { file.failWrite(stream); throw e; }
                var edit = p.edit().putString("revision", revision).putString("hash", DriveApi.digest(bytes));
                String salt = box.getString("salt");
                if (!salt.equals(p.getString("salt","")) || resume) protect(edit);
                edit.putString("salt",salt).putInt("count",count).putBoolean("paused",false);
                if (resume) edit.remove("verifiedCount");
                if (call.getBoolean("now", false)) edit.remove("uploaded").putBoolean("requested", true);
                if (!edit.commit()) throw new IOException();
                BackupWorker.schedule(getContext(), call.getBoolean("now", false));
            }
            call.resolve();
        } catch (Exception e) { call.reject("Unable to prepare backup. Check device storage."); }
    }

    @PluginMethod public void disconnect(PluginCall call) {
        BackupWorker.disconnect(getContext());
        call.resolve();
    }
}
