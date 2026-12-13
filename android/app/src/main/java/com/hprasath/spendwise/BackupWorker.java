package com.hprasath.spendwise;

import android.content.*;
import android.util.AtomicFile;
import androidx.work.*;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.tasks.Tasks;
import java.io.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

public final class BackupWorker extends Worker {
    private static final String DAILY = "spendwise.daily";
    private static final String NOW = "spendwise.now";
    private static final Object UPLOAD = new Object();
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
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, 6);
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis()) next.add(Calendar.DATE, 1);
        manager.enqueueUniquePeriodicWork(DAILY, ExistingPeriodicWorkPolicy.KEEP,
            new PeriodicWorkRequest.Builder(BackupWorker.class, 1, TimeUnit.DAYS)
                .setInitialDelay(next.getTimeInMillis() - System.currentTimeMillis(), TimeUnit.MILLISECONDS)
                .setConstraints(network).build());
        if (now) manager.enqueueUniqueWork(NOW, ExistingWorkPolicy.KEEP,
            new OneTimeWorkRequest.Builder(BackupWorker.class).setConstraints(network).build());
    }

    static void disconnect(Context c) {
        synchronized (STATE) {
            prefs(c).edit().clear().commit();
            pending(c).delete();
            WorkManager.getInstance(c).cancelUniqueWork(DAILY);
            WorkManager.getInstance(c).cancelUniqueWork(NOW);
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
                String revision;
                synchronized (STATE) {
                    revision = p.getString("revision", "");
                    if (revision.isEmpty() || revision.equals(p.getString("uploaded", ""))) return Result.success();
                    data = pending(c).readFully();
                    if (!DriveApi.digest(data).equals(p.getString("hash", ""))) throw new IOException();
                }
                var result = Tasks.await(Identity.getAuthorizationClient(c)
                    .authorize(DriveApi.request(p.getString("email", ""))), 60, TimeUnit.SECONDS);
                if (result.hasResolution()) throw new SecurityException();
                DriveApi drive = new DriveApi(result.getAccessToken());
                if (!drive.user().getString("permissionId").equals(p.getString("owner", "")))
                    throw new SecurityException();
                if (isStopped() || !session.equals(p.getString("session", ""))) return Result.success();
                drive.upload(data);
                synchronized (STATE) {
                    if (session.equals(p.getString("session", "")))
                        p.edit().putLong("last", System.currentTimeMillis()).putString("uploaded", revision)
                            .remove("error").commit();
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
