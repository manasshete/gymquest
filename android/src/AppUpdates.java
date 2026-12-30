package app.gymquest.tracker;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONException;
import org.json.JSONObject;

final class AppUpdates {
    static final int INSTALL_PERMISSION = 102;
    private static final String BASE = "https://gymquest-woad.vercel.app/";
    private static final int MAX_APK = 64 * 1024 * 1024;
    private final Activity activity;
    private final WebView web;
    private final ExecutorService executor;
    private final File apk;
    private final PackageInfo installed;
    private volatile String status = "idle";
    private volatile String available = "";
    private boolean busy;

    AppUpdates(Activity activity, WebView web, ExecutorService executor) {
        this.activity = activity;
        this.web = web;
        this.executor = executor;
        apk = new File(activity.getCacheDir(), "updates/GymQuest.apk");
        try {
            installed = activity.getPackageManager().getPackageInfo(activity.getPackageName(), signingFlags());
        } catch (PackageManager.NameNotFoundException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    @JavascriptInterface public String version() { return installed.versionName; }
    @JavascriptInterface public String available() { return available; }
    @JavascriptInterface public String status() { return status; }

    @JavascriptInterface
    public void check() {
        activity.runOnUiThread(() -> run(false));
    }

    @JavascriptInterface
    public void install() {
        activity.runOnUiThread(() -> {
            if ("ready".equals(status) && apk.isFile()) {
                openInstaller();
                return;
            }
            if (!"available".equals(status) || busy || activity.isFinishing() || activity.isDestroyed()) return;
            // The web UI can request a check, but only a native user action starts installation.
            new android.app.AlertDialog.Builder(activity)
                    .setTitle("Update GymQuest to " + available + "?")
                    .setMessage("GymQuest will download the update. Android will ask you to confirm installation.")
                    .setNegativeButton("Later", null)
                    .setPositiveButton("Download", (dialog, choice) -> run(true))
                    .show();
        });
    }

    private void publish(String next) {
        status = next;
        if (!activity.isDestroyed() && !activity.isFinishing()) {
            web.evaluateJavascript("window.dispatchEvent(new Event('gymquest-update'))", null);
        }
    }

    private void run(boolean download) {
        if (busy || activity.isFinishing() || activity.isDestroyed()) return;
        busy = true;
        publish(download ? "downloading" : "checking");
        executor.execute(() -> {
            String result;
            try {
                JSONObject release = new JSONObject(new String(read("android.json", 4096, null), StandardCharsets.UTF_8));
                int code = release.getInt("versionCode");
                String name = release.getString("versionName");
                String sha = release.getString("sha256");
                if (!name.matches("[0-9]+\\.[0-9]+\\.[0-9]+") || !sha.matches("[0-9a-f]{64}")) {
                    throw new IOException("Invalid release");
                }
                if (code <= codeOf(installed)) {
                    available = "";
                    result = "current";
                } else if (download && available.equals(name)) {
                    download(code, sha);
                    result = "ready";
                } else {
                    available = name;
                    result = "available";
                }
            } catch (IOException | JSONException | NoSuchAlgorithmException | SecurityException failure) {
                result = "error";
            }
            String next = result;
            activity.runOnUiThread(() -> {
                busy = false;
                publish(next);
                if ("ready".equals(next) && activity.hasWindowFocus()) openInstaller();
            });
        });
    }

    private static byte[] read(String path, int limit, File file) throws IOException {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(BASE + path).openConnection();
        connection.setConnectTimeout(5000);
        connection.setReadTimeout(15000);
        connection.setUseCaches(false);
        connection.setInstanceFollowRedirects(false);
        ByteArrayOutputStream memory = new ByteArrayOutputStream();
        try {
            if (connection.getResponseCode() != 200 || connection.getContentLengthLong() > limit) {
                throw new IOException("Update unavailable");
            }
            try (InputStream input = connection.getInputStream();
                    java.io.OutputStream output = file == null ? memory : new FileOutputStream(file)) {
                byte[] buffer = new byte[16384];
                int count, total = 0;
                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    if (total > limit) throw new IOException("Update too large");
                    output.write(buffer, 0, count);
                }
            }
            return memory.toByteArray();
        } finally {
            connection.disconnect();
        }
    }

    private void download(int code, String sha) throws IOException, NoSuchAlgorithmException {
        File directory = apk.getParentFile();
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("No update storage");
        if (apk.exists() && matches(apk, sha, code)) return;
        File temp = new File(directory, "download.apk");
        try {
            read("GymQuest.apk?v=" + code, MAX_APK, temp);
            if (!matches(temp, sha, code) || !temp.renameTo(apk)) throw new IOException("Invalid APK");
        } finally {
            temp.delete();
        }
    }

    private boolean matches(File file, String sha, int code) throws IOException, NoSuchAlgorithmException {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream input = new java.io.FileInputStream(file)) {
            byte[] buffer = new byte[16384];
            int count;
            while ((count = input.read(buffer)) != -1) digest.update(buffer, 0, count);
        }
        StringBuilder hash = new StringBuilder();
        for (byte value : digest.digest()) hash.append(String.format("%02x", value & 255));
        if (!sha.contentEquals(hash)) return false;
        PackageInfo candidate = activity.getPackageManager().getPackageArchiveInfo(file.getPath(), signingFlags());
        return candidate != null && installed.packageName.equals(candidate.packageName)
                && codeOf(candidate) == code && available.equals(candidate.versionName)
                && signers(installed) != null && Arrays.equals(signers(installed), signers(candidate));
    }

    private static int signingFlags() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    private static Signature[] signers(PackageInfo info) {
        if (Build.VERSION.SDK_INT < 28) return info.signatures;
        return info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners();
    }

    private static long codeOf(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    void openInstaller() {
        if (activity.isFinishing() || activity.isDestroyed() || !"ready".equals(status)) return;
        try {
            if (!activity.getPackageManager().canRequestPackageInstalls()) {
                activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName())), INSTALL_PERMISSION);
                return;
            }
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".updates", apk);
            activity.startActivity(new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (ActivityNotFoundException | SecurityException | IllegalArgumentException failure) {
            publish("error");
        }
    }

    void permissionReturned() {
        if (activity.getPackageManager().canRequestPackageInstalls()) openInstaller();
        else publish("available");
    }
}
