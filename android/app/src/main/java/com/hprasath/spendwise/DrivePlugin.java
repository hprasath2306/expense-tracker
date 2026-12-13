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
    private PluginCall login;
    private PluginCall export;
    private ActivityResultLauncher<String> picker;
    private ActivityResultLauncher<IntentSenderRequest> launcher;

    @Override public void load() {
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
        out.put("connected", p.contains("session"));
        out.put("email", p.getString("email", ""));
        out.put("last", p.getLong("last", 0));
        out.put("error", p.getString("error", ""));
        out.put("revision", p.getString("revision", ""));
        out.put("uploaded", p.getString("uploaded", ""));
        call.resolve(out);
    }

    @PluginMethod public void stage(PluginCall call) {
        try {
            synchronized (BackupWorker.STATE) {
                SharedPreferences p = BackupWorker.prefs(getContext());
                if (!p.contains("session")) throw new IOException();
                String revision = call.getString("revision");
                String encrypted = call.getString("encrypted");
                if (encrypted != null) {
                    JSONObject box = new JSONObject(encrypted);
                    if (!"spendwise-encrypted".equals(box.getString("app")) || box.length() != 5 ||
                        box.getInt("version") != 1 || box.getString("ciphertext").isEmpty() ||
                        box.getString("iv").isEmpty() || box.getString("salt").isEmpty())
                        throw new IOException();
                    byte[] bytes = encrypted.getBytes(StandardCharsets.UTF_8);
                    AtomicFile file = BackupWorker.pending(getContext());
                    FileOutputStream stream = file.startWrite();
                    try {
                        stream.write(bytes);
                        file.finishWrite(stream);
                    } catch (IOException e) { file.failWrite(stream); throw e; }
                    var edit = p.edit().putString("revision", revision).putString("hash", DriveApi.digest(bytes));
                    if (call.getBoolean("now", false)) edit.remove("uploaded");
                    if (!edit.commit()) throw new IOException();
                }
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
