package com.hprasath.spendwise;

import android.accounts.Account;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.common.api.Scope;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.json.*;

final class DriveApi {
    private static final String API = "https://www.googleapis.com/drive/v3/";
    private static final String UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,sha256Checksum";
    private final String token;

    static AuthorizationRequest request(String email) {
        var builder = AuthorizationRequest.builder().setRequestedScopes(
            Collections.singletonList(new Scope("https://www.googleapis.com/auth/drive.file")));
        if (!email.isEmpty()) builder.setAccount(new Account(email, "com.google"));
        return builder.build();
    }

    DriveApi(String token) {
        if (token == null || token.isEmpty()) throw new SecurityException();
        this.token = token;
    }

    private JSONObject send(String url, String type, byte[] body) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(45000);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                connection.setRequestMethod("POST");
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", type);
                connection.setFixedLengthStreamingMode(body.length);
                try (OutputStream stream = connection.getOutputStream()) { stream.write(body); }
            }
            int code = connection.getResponseCode();
            if (code == 401) throw new SecurityException();
            if (code < 200 || code >= 300) throw new IOException("Drive HTTP " + code);
            try (BufferedReader in = new BufferedReader(new InputStreamReader(
                    connection.getInputStream(), StandardCharsets.UTF_8))) {
                StringBuilder out = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) out.append(line);
                return new JSONObject(out.toString());
            }
        } finally {
            connection.disconnect();
        }
    }

    JSONObject user() throws Exception {
        return send(API + "about?fields=user(permissionId,emailAddress)", null, null).getJSONObject("user");
    }

    private String folder() throws Exception {
        String mime = "application/vnd.google-apps.folder";
        String query = "trashed=false and mimeType='" + mime +
            "' and appProperties has { key='spendwise' and value='backups' }";
        JSONObject result = send(API + "files?spaces=drive&fields=incompleteSearch,files(id)&q=" +
            URLEncoder.encode(query, "UTF-8"), null, null);
        if (result.optBoolean("incompleteSearch")) throw new IOException();
        JSONArray files = result.getJSONArray("files");
        if (files.length() > 0) return files.getJSONObject(0).getString("id");
        JSONObject metadata = new JSONObject().put("name", "SpendWise Backups")
            .put("mimeType", mime).put("appProperties", new JSONObject().put("spendwise", "backups"));
        return send(API + "files?fields=id", "application/json",
            metadata.toString().getBytes(StandardCharsets.UTF_8)).getString("id");
    }

    static String digest(byte[] bytes) throws Exception {
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(bytes);
        StringBuilder result = new StringBuilder();
        for (byte b : hash) result.append(String.format(Locale.ROOT, "%02x", b & 255));
        return result.toString();
    }

    void upload(byte[] encrypted) throws Exception {
        String boundary = UUID.randomUUID().toString();
        String name = "SpendWise-" + new java.text.SimpleDateFormat(
            "yyyy-MM-dd-HHmmss", Locale.US).format(new Date()) + ".spendwise";
        JSONObject meta = new JSONObject().put("name", name).put("parents", new JSONArray().put(folder()));
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        body.write(("--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
            meta + "\r\n--" + boundary + "\r\nContent-Type: application/octet-stream\r\n\r\n")
            .getBytes(StandardCharsets.UTF_8));
        body.write(encrypted);
        body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        JSONObject result = send(UPLOAD, "multipart/related; boundary=" + boundary, body.toByteArray());
        if (!digest(encrypted).equalsIgnoreCase(result.getString("sha256Checksum")))
            throw new IOException("Upload verification failed");
    }
}
