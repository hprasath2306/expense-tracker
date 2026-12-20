package com.hprasath.spendwise;

import android.content.*;
import android.util.AtomicFile;
import androidx.work.*;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.tasks.Tasks;
import org.json.JSONObject;
import java.io.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

public final class BackupWorker extends Worker {
    private static final String DAILY = "spendwise.daily";
    private static final String NOW = "spendwise.now";
    static final Object UPLOAD = new Object();
    static final Object STATE = new Object();

    public BackupWorker(Context context, WorkerParameters params) { super(context, params); }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("drive", Context.MODE_PRIVATE);
    }

    static AtomicFile pending(Context c) {
        return new AtomicFile(new File(c.getNoBackupFilesDir(), "pending.spendwise"));
    }

    static void schedule(Context c, boolean now) {
        WorkManager manager = WorkManager.getInstance(c);
        Constraints network = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        SharedPreferences p = prefs(c);
        String mode = p.getString("mode", "daily");
        if (!mode.equals("manual")) {
            String time = p.getString("time", "06:00");
            Calendar next = Calendar.getInstance();
            next.set(Calendar.HOUR_OF_DAY, Integer.parseInt(time.substring(0,2)));
            next.set(Calendar.MINUTE, Integer.parseInt(time.substring(3)));
            next.set(Calendar.SECOND, 0);
            if (next.getTimeInMillis() <= System.currentTimeMillis()) next.add(Calendar.DATE, 1);
            manager.enqueueUniquePeriodicWork(DAILY, ExistingPeriodicWorkPolicy.KEEP,
                new PeriodicWorkRequest.Builder(BackupWorker.class, 1, TimeUnit.DAYS)
                    .setInitialDelay(next.getTimeInMillis() - System.currentTimeMillis(), TimeUnit.MILLISECONDS)
                    .setConstraints(network).build());
        }
        if (now) manager.enqueueUniqueWork(NOW, ExistingWorkPolicy.REPLACE,
            new OneTimeWorkRequest.Builder(BackupWorker.class).addTag(NOW).setConstraints(network).build());
    }

    static void disconnect(Context c) {
        synchronized (STATE) {
            prefs(c).edit().clear().commit();
            pending(c).delete();
            WorkManager.getInstance(c).cancelUniqueWork(DAILY);
            WorkManager.getInstance(c).cancelUniqueWork(NOW);
        }
    }

    static void reschedule(Context c) {
        WorkManager.getInstance(c).cancelUniqueWork(DAILY);
        if (prefs(c).contains("revision")) schedule(c, false);
    }

    static DriveApi authorize(Context c, SharedPreferences p) throws Exception {
        var result = Tasks.await(Identity.getAuthorizationClient(c)
            .authorize(DriveApi.request(p.getString("email", ""))), 60, TimeUnit.SECONDS);
        if (result.hasResolution()) throw new SecurityException();
        DriveApi drive = new DriveApi(result.getAccessToken());
        if (!drive.user().getString("permissionId").equals(p.getString("owner", "")))
            throw new SecurityException();
        return drive;
    }

    // Only locally recorded, checksum-verified uploads can ever become trash candidates.
    private void rotate(DriveApi drive, SharedPreferences p, String batch, String latest) throws Exception {
        JSONObject index = new JSONObject(p.getString("copies", "{}"));
        Map<String, JSONObject> files = drive.history();
        Map<String, Long> dates = new HashMap<>();
        for (Iterator<String> keys = index.keys(); keys.hasNext();) {
            String id = keys.next();
            JSONObject entry = index.getJSONObject(id), file = files.get(id);
            if (file != null && !file.optBoolean("shared") &&
                    entry.getString("hash").equalsIgnoreCase(file.getString("sha256Checksum")))
                dates.put(id, entry.getLong("time"));
        }
        if (!dates.containsKey(latest)) return;
        Set<String> expired = Retention.expired(dates, p.getString("mode", "daily"), System.currentTimeMillis());
        if (expired.contains(latest)) return;
        for (String id : expired) {
            if (isStopped() || !batch.equals(p.getString("batch", "")) ||
                    p.getBoolean("paused", false) || !p.getBoolean("smart", false)) return;
            drive.trash(id);
            index.remove(id);
        }
        synchronized (STATE) {
            if (batch.equals(p.getString("batch", "")))
                p.edit().putString("copies", index.toString()).remove("cleanupError").commit();
        }
    }

    @Override public Result doWork() {
        synchronized (UPLOAD) {
            Context c = getApplicationContext();
            SharedPreferences p = prefs(c);
            String session = p.getString("session", "");
            if (session.isEmpty() || isStopped()) return Result.success();
            try {
                byte[] data;
                String revision, batch;
                int count;
                boolean immediate = getTags().contains(NOW);
                synchronized (STATE) {
                    // An upgrade must never upload an old queued file or silently change privacy.
                    if (!p.getBoolean("readable", false) || !p.getBoolean("readableSnapshot", false))
                        return Result.success();
                    if (p.getBoolean("paused", false)) return Result.success();
                    String mode = p.getString("mode","daily");
                    immediate = immediate || p.getBoolean("requested", false);
                    if (!immediate && !Retention.due(mode, p.getLong("last",0), System.currentTimeMillis()))
                        return Result.success();
                    count = p.getInt("count", -1);
                    batch = p.getString("batch", "");
                    revision = p.getString("revision", "");
                    if (revision.isEmpty() || revision.equals(p.getString("uploaded", ""))) return Result.success();
                    data = pending(c).readFully();
                    if (!DriveApi.digest(data).equals(p.getString("hash", ""))) throw new IOException();
                }
                DriveApi drive = authorize(c, p);
                if (isStopped() || !session.equals(p.getString("session", "")) ||
                        !batch.equals(p.getString("batch", "")) ||
                        p.getBoolean("paused", false)) return Result.success();
                String id = drive.upload(data);
                long now = System.currentTimeMillis();
                synchronized (STATE) {
                    if (!session.equals(p.getString("session", "")) || !batch.equals(p.getString("batch","")))
                        return Result.success();
                    var edit = p.edit().putLong("last", now).putString("uploaded", revision)
                        .putInt("verifiedCount", count).remove("error");
                    if (revision.equals(p.getString("revision", ""))) edit.remove("requested");
                    boolean manage = !immediate && !batch.isEmpty() && p.getBoolean("smart", false)
                        && !p.getBoolean("paused", false);
                    if (manage) {
                        JSONObject index = new JSONObject(p.getString("copies", "{}"));
                        index.put(id, new JSONObject().put("time", now).put("hash", DriveApi.digest(data)));
                        edit.putString("copies", index.toString());
                    }
                    if (!edit.commit() || !manage) return Result.success();
                }
                try { rotate(drive, p, batch, id); }
                catch (Exception cleanup) {
                    if (session.equals(p.getString("session","")))
                        p.edit().putBoolean("cleanupError",true).apply();
                }
                return Result.success();
            } catch (Exception ex) {
                boolean reconnect = ex instanceof SecurityException;
                synchronized (STATE) {
                    if (!session.equals(p.getString("session", ""))) return Result.success();
                    p.edit().putString("error", reconnect ? "Reconnect Google Drive to resume backups."
                        : "Backup failed. Check your connection and Drive storage.").commit();
                }
                return reconnect || getRunAttemptCount() >= 4 ? Result.success() : Result.retry();
            }
        }
    }
}
