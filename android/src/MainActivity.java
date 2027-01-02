package app.gymquest.tracker;

import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
import android.webkit.PermissionRequest;
import android.webkit.JavascriptInterface;
import java.util.ArrayList;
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
import android.view.HapticFeedbackConstants;
import android.os.SystemClock;
import android.widget.FrameLayout;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

public final class MainActivity extends Activity {
    // A stable HTTPS origin keeps localStorage available across app updates.
    private static final String HOME = "https://appassets.androidplatform.net/gymquest.html";
    private static final String UPDATE = "https://gymquest-woad.vercel.app/mobile.gq";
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
    private static final int CALL_PERMISSION = 103;
    private PermissionRequest callPermission;

    private boolean trustedCallOrigin(PermissionRequest request) {
        Uri origin = request.getOrigin();
        return "https".equals(origin.getScheme()) &&
            "appassets.androidplatform.net".equals(origin.getHost()) &&
            (origin.getPort() == -1 || origin.getPort() == 443) &&
            webView.getUrl() != null && webView.getUrl().split("#", 2)[0].equals(HOME);
    }

    private String androidPermission(String resource) {
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        return null;
    }

    private void finishCallPermission() {
        PermissionRequest request = callPermission;
        callPermission = null;
        if (request == null) return;
        if (!trustedCallOrigin(request) || isFinishing() || isDestroyed()) { request.deny(); return; }
        for (String resource : request.getResources()) {
            String permission = androidPermission(resource);
            if (permission == null || checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
                request.deny(); return;
            }
        }
        request.grant(request.getResources());
    }

    private final class CallBridge {
        @JavascriptInterface public boolean supported() { return true; }

        @JavascriptInterface public void ring(String userId, String call, String room, String expires) {
            runOnUiThread(() -> {
                if (isDestroyed() || webView.getUrl() == null
                        || !HOME.equals(webView.getUrl().split("#", 2)[0])) return;
                try {
                    PushService.ringCall(MainActivity.this, userId, call, room, Long.parseLong(expires));
                } catch (NumberFormatException ignored) {}
            });
        }

        @JavascriptInterface public void stopRing(String userId, String call) {
            runOnUiThread(() -> {
                if (isDestroyed() || webView.getUrl() == null
                        || !HOME.equals(webView.getUrl().split("#", 2)[0])) return;
                PushService.stopCall(MainActivity.this, userId, call);
            });
        }
    }

    private long lastHaptic;
    private final class HapticBridge {
        @JavascriptInterface public void completeSet() {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed() || !hasWindowFocus() || webView == null
                        || webView.getUrl() == null || !HOME.equals(webView.getUrl().split("#", 2)[0])) return;
                long now = SystemClock.elapsedRealtime();
                if (now - lastHaptic < 100) return;
                lastHaptic = now;
                // Respect Android's touch-feedback setting. No vibrator permission or custom pattern.
                webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
            });
        }
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        cached = new AtomicFile(new File(getFilesDir(), "mobile.gq"));
        etag = getPreferences(MODE_PRIVATE).getString("signedEtag", null);
        webView = new WebView(this);
        notifications = new NotificationBridge(this);
        webView.addJavascriptInterface(notifications, "GymQuestNotifications");
        webView.addJavascriptInterface(new CallBridge(), "GymQuestCalls");
        webView.addJavascriptInterface(new HapticBridge(), "GymQuestHaptics");
        appUpdates = new AppUpdates(this, webView, updates);
        webView.addJavascriptInterface(appUpdates, "GymQuestUpdates");
        pendingDestination = PushService.destination(getIntent(), this);
        webView.setBackgroundColor(Color.rgb(65, 101, 103));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (!trustedCallOrigin(request) || callPermission != null) { request.deny(); return; }
                    ArrayList<String> missing = new ArrayList<>();
                    for (String resource : request.getResources()) {
                        String permission = androidPermission(resource);
                        if (permission == null) { request.deny(); return; }
                        if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED)
                            missing.add(permission);
                    }
                    callPermission = request;
                    if (missing.isEmpty()) finishCallPermission();
                    else requestPermissions(missing.toArray(new String[0]), CALL_PERMISSION);
                });
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (callPermission == request) callPermission = null;
            }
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
        if (code == CALL_PERMISSION) finishCallPermission();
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

    private long minimumRevision() {
        return Math.max(BuildConfig.BUNDLED_AT, getPreferences(MODE_PRIVATE).getLong("revision", 0L));
    }

    private synchronized InputStream openApp() throws IOException {
        try (InputStream source = cached.openRead()) {
            return new SignedPage(source, BuildConfig.MOBILE_KEY, minimumRevision()).html();
        } catch (IOException missing) {
            etag = null;
            getPreferences(MODE_PRIVATE).edit().remove("signedEtag").apply();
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
            String version = connection.getHeaderField("ETag");
            if (version != null && version.equals(etag) && cached.getBaseFile().exists()) return false;
            try (InputStream stream = connection.getInputStream()) {
                return saveUpdate(stream, version);
            }
        } catch (IOException offline) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private boolean saveUpdate(InputStream stream, String version) throws IOException {
        SignedPage page = new SignedPage(stream, BuildConfig.MOBILE_KEY, minimumRevision());
        return commitUpdate(page, version);
    }

    private synchronized boolean commitUpdate(SignedPage page, String version) throws IOException {
        FileOutputStream output = cached.startWrite();
        try {
            output.write(page.bytes);
            cached.finishWrite(output);
            etag = version;
            getPreferences(MODE_PRIVATE).edit().putString("signedEtag", version)
                    .putLong("revision", page.revision).apply();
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
                webView.evaluateJavascript("!document.querySelector('dialog[open], form, .callOverlay')", idle -> {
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
        if (callPermission != null) { callPermission.deny(); callPermission = null; }
        updates.shutdownNow();
        setContentView(new android.view.View(this));
        webView.destroy();
        super.onDestroy();
    }
}
