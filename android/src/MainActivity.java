package app.gymquest.tracker;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;
import android.util.AtomicFile;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

public final class MainActivity extends Activity {
    // A stable HTTPS origin keeps localStorage available across app updates.
    private static final String HOME = "https://appassets.androidplatform.net/gymquest.html";
    private static final String UPDATE = "https://gymquest-woad.vercel.app/mobile.html";
    private final ExecutorService updates = Executors.newSingleThreadExecutor();
    private AtomicFile cached;
    private String etag;
    private boolean reloadPending;
    private WebView webView;
    private NotificationBridge notifications;
    private AppUpdates appUpdates;
    private String pendingDestination;
    private static final int PICK_PHOTO = 100;
    private ValueCallback<Uri[]> photoCallback;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        cached = new AtomicFile(new File(getFilesDir(), "mobile.html"));
        etag = getPreferences(MODE_PRIVATE).getString("etag", null);
        webView = new WebView(this);
        notifications = new NotificationBridge(this);
        webView.addJavascriptInterface(notifications, "GymQuestNotifications");
        appUpdates = new AppUpdates(this, webView, updates);
        webView.addJavascriptInterface(appUpdates, "GymQuestUpdates");
        pendingDestination = PushService.destination(getIntent(), this);
        webView.setBackgroundColor(Color.rgb(65, 101, 103));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                finishPhotoSelection(null);
                photoCallback = callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("image/*")
                        .putExtra(Intent.EXTRA_MIME_TYPES, new String[] {
                            "image/jpeg", "image/png", "image/webp"
                        });
                try {
                    startActivityForResult(picker, PICK_PHOTO);
                } catch (ActivityNotFoundException error) {
                    finishPhotoSelection(null);
                }
                return true;
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request.isForMainFrame() && HOME.equals(request.getUrl().buildUpon().fragment(null).build().toString())) {
                    try {
                        return new WebResourceResponse("text/html", "UTF-8", openApp());
                    } catch (IOException error) {
                        throw new IllegalStateException("GymQuest asset missing", error);
                    }
                }
                if (!request.isForMainFrame() && "https".equals(request.getUrl().getScheme())
                        && "tnmwzzazoqvneoqqxepa.supabase.co".equals(request.getUrl().getHost())) {
                    return null;
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOME.equals(request.getUrl().buildUpon().fragment(null).build().toString());
            }
        });

        // WebView padding alone does not resize the page viewport or fixed navigation.
        FrameLayout container = new FrameLayout(this);
        container.addView(webView);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            container.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets margins = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(margins.left, margins.top, margins.right, margins.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(container);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        updates.execute(() -> {
            downloadUpdate();
            runOnUiThread(() -> {
                if (!isDestroyed() && !isFinishing()) {
                    webView.loadUrl(HOME + pendingDestination);
                    pendingDestination = "";
                }
            });
        });
        appUpdates.check();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String destination = PushService.destination(intent, this);
        if (destination.isEmpty()) return;
        if (webView.getUrl() == null) {
            pendingDestination = destination;
        } else {
            webView.evaluateJavascript("location.hash = '" + destination
                    + "'; window.dispatchEvent(new Event('hashchange'))", null);
        }
    }

    void refreshNotifications() {
        if (!isFinishing() && !isDestroyed()) {
            webView.evaluateJavascript("window.dispatchEvent(new Event('gymquest-notifications'))", null);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == 101) {
            notifications.fetchToken();
            ReminderReceiver.schedule(this);
            refreshNotifications();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        notifications.fetchToken();
        ReminderReceiver.schedule(this);
        refreshNotifications();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent result) {
        super.onActivityResult(requestCode, resultCode, result);
        if (requestCode == AppUpdates.INSTALL_PERMISSION) {
            appUpdates.permissionReturned();
            return;
        }
        if (requestCode != PICK_PHOTO) return;
        Uri uri = resultCode == RESULT_OK && result != null ? result.getData() : null;
        if (uri == null || !"content".equals(uri.getScheme())
                || checkUriPermission(uri, android.os.Process.myPid(), android.os.Process.myUid(),
                        Intent.FLAG_GRANT_READ_URI_PERMISSION) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            finishPhotoSelection(null);
            return;
        }
        finishPhotoSelection(new Uri[] { uri });
    }

    private void finishPhotoSelection(Uri[] selection) {
        if (photoCallback == null) return;
        ValueCallback<Uri[]> callback = photoCallback;
        photoCallback = null;
        callback.onReceiveValue(selection);
    }

    private synchronized InputStream openApp() throws IOException {
        try {
            return cached.openRead();
        } catch (IOException missing) {
            return getAssets().open("GymQuest.html");
        }
    }

    private boolean downloadUpdate() {
        HttpsURLConnection connection = null;
        try {
            connection = (HttpsURLConnection) new URL(UPDATE).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(4000);
            connection.setReadTimeout(6000);
            connection.setUseCaches(false);
            if (etag != null && cached.getBaseFile().exists()) {
                connection.setRequestProperty("If-None-Match", etag);
            }
            if (connection.getResponseCode() != 200) return false;
            String type = connection.getContentType();
            if (type == null || !type.startsWith("text/html")) return false;
            String version = connection.getHeaderField("ETag");
            if (version != null && version.equals(etag) && cached.getBaseFile().exists()) return false;
            try (InputStream stream = connection.getInputStream()) {
                if (!saveUpdate(stream)) return false;
            }
            etag = version;
            getPreferences(MODE_PRIVATE).edit().putString("etag", version).apply();
            return true;
        } catch (IOException offline) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    // Only replace a complete, self-contained GymQuest build. Keep the previous copy on failure.
    private boolean saveUpdate(InputStream stream) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        int count;
        while ((count = stream.read(buffer)) != -1) {
            if (bytes.size() + count > 12 * 1024 * 1024) throw new IOException("Update too large");
            bytes.write(buffer, 0, count);
        }
        String html = bytes.toString(StandardCharsets.UTF_8.name());
        if (!html.contains("<div id=\"root\"></div>") || !html.contains("<script type=\"module\">")
                || !html.endsWith("<!-- GymQuest build complete -->\n")) {
            throw new IOException("Invalid update");
        }
        FileOutputStream output = cached.startWrite();
        try {
            bytes.writeTo(output);
            cached.finishWrite(output);
            return true;
        } catch (IOException error) {
            cached.failWrite(output);
            throw error;
        }
    }

    @Override
    protected void onRestart() {
        super.onRestart();
        if (!"ready".equals(appUpdates.status())) appUpdates.check();
        updates.execute(() -> {
            boolean changed = downloadUpdate();
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing()) return;
                reloadPending |= changed;
                if (!reloadPending) return;
                webView.evaluateJavascript("!document.querySelector('dialog[open], form')", idle -> {
                    if ("true".equals(idle) && !isDestroyed() && !isFinishing()) {
                        reloadPending = false;
                        webView.reload();
                    }
                });
            });
        });
    }

    @Override
    public void onBackPressed() {
        handleBack();
    }

    private void handleBack() {
        webView.evaluateJavascript(
                "(() => { const dialog = document.querySelector('dialog[open]');"
                + " if (!dialog) return false; dialog.querySelector('button').click(); return true; })()",
                handled -> {
                    if (isFinishing() || isDestroyed() || "true".equals(handled)) return;
                    if (webView.canGoBack()) webView.goBack();
                    else finish();
                });
    }

    @Override
    protected void onDestroy() {
        finishPhotoSelection(null);
        updates.shutdownNow();
        setContentView(new android.view.View(this));
        webView.destroy();
        super.onDestroy();
    }
}
