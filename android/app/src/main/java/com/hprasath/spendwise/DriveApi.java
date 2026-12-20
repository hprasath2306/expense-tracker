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
        return new JSONObject(new String(fetch(url, type, body, "POST"), StandardCharsets.UTF_8));
    }

    private byte[] fetch(String url, String type, byte[] body, String method) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(45000);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                connection.setRequestMethod(method);
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", type);
                connection.setFixedLengthStreamingMode(body.length);
                try (OutputStream stream = connection.getOutputStream()) { stream.write(body); }
            }
            int code = connection.getResponseCode();
            if (code == 401) throw new SecurityException();
            if (code < 200 || code >= 300) throw new IOException("Drive HTTP " + code);
            try (InputStream in = connection.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int count;
                while ((count = in.read(buffer)) != -1) {
                    if (out.size() + count > 24000000) throw new IOException("File too large");
                    out.write(buffer, 0, count);
                }
                return out.toByteArray();
            }
        } finally {
            connection.disconnect();
        }
    }

    JSONObject user() throws Exception {
        return send(API + "about?fields=user(permissionId,emailAddress)", null, null).getJSONObject("user");
    }

    private List<String> folders(boolean forUpload) throws Exception {
        String mime = "application/vnd.google-apps.folder";
        String query = "trashed=false and 'me' in owners and mimeType='" + mime +
            "' and appProperties has { key='spendwise' and value='backups' }";
        JSONObject result = send(API + "files?spaces=drive&fields=incompleteSearch,files(id,shared)&q=" +
            URLEncoder.encode(query, "UTF-8"), null, null);
        if (result.optBoolean("incompleteSearch")) throw new IOException();
        JSONArray files = result.getJSONArray("files");
        List<String> ids = new ArrayList<>();
        for (int i=0; i<files.length(); i++) {
            JSONObject folder = files.getJSONObject(i);
            // Users may have shared their old folder while backups were encrypted.
            if (forUpload && folder.optBoolean("shared", true)) continue;
            ids.add(folder.getString("id"));
        }
        return ids;
    }

    private String folder() throws Exception {
        List<String> ids = folders(true);
        if (!ids.isEmpty()) return ids.get(0);
        String mime = "application/vnd.google-apps.folder";
        JSONObject metadata = new JSONObject().put("name", "SpendHush Backups")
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

    String upload(byte[] contents) throws Exception {
        String boundary = UUID.randomUUID().toString();
        String name = "SpendHush-" + new java.text.SimpleDateFormat(
            "yyyy-MM-dd-HHmmss", Locale.US).format(new Date()) + ".spendwise";
        JSONObject meta = new JSONObject().put("name", name).put("parents", new JSONArray().put(folder()));
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        body.write(("--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
            meta + "\r\n--" + boundary + "\r\nContent-Type: application/octet-stream\r\n\r\n")
            .getBytes(StandardCharsets.UTF_8));
        body.write(contents);
        body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        JSONObject result = send(UPLOAD, "multipart/related; boundary=" + boundary, body.toByteArray());
        if (!digest(contents).equalsIgnoreCase(result.getString("sha256Checksum")))
            throw new IOException("Upload verification failed");
        return result.getString("id");
    }

    // Restrict history to owned, app-created backups, including pre-rename files.
    Map<String, JSONObject> history() throws Exception {
        Map<String, JSONObject> found = new LinkedHashMap<>();
        for (String parent : folders(false)) {
            String q = "trashed=false and 'me' in owners and '" + parent + "' in parents";
            String base = API + "files?spaces=drive&pageSize=1000&orderBy=createdTime%20desc" +
                "&fields=nextPageToken,incompleteSearch,files(id,name,createdTime,sha256Checksum,shared)&q=" +
                URLEncoder.encode(q, "UTF-8");
            String page = "";
            do {
                JSONObject response = send(base + page, null, null);
                if (response.optBoolean("incompleteSearch")) throw new IOException();
                JSONArray files = response.getJSONArray("files");
                for (int i=0; i<files.length(); i++) {
                    JSONObject file = files.getJSONObject(i);
                    if (file.getString("name").matches("Spend(Wise|Hush)-[0-9-]+[.]spendwise")
                            && file.has("sha256Checksum")) found.put(file.getString("id"), file);
                }
                String token = response.optString("nextPageToken");
                page = token.isEmpty() ? "" : "&pageToken=" + URLEncoder.encode(token, "UTF-8");
            } while (!page.isEmpty());
        }
        return found;
    }

    String download(String id) throws Exception {
        JSONObject file = history().get(id);
        if (file == null) throw new IOException();
        byte[] bytes = fetch(API + "files/" + id + "?alt=media", null, null, "GET");
        if (!digest(bytes).equalsIgnoreCase(file.getString("sha256Checksum"))) throw new IOException();
        return new String(bytes, StandardCharsets.UTF_8);
    }

    void trash(String id) throws Exception {
        byte[] body = new JSONObject().put("trashed", true).toString().getBytes(StandardCharsets.UTF_8);
        byte[] result = fetch(API + "files/" + id + "?fields=trashed", "application/json", body, "PATCH");
        if (!new JSONObject(new String(result, StandardCharsets.UTF_8)).getBoolean("trashed"))
            throw new IOException();
    }
}
