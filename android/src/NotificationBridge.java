package app.gymquest.tracker;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.UUID;

/** Exposed only to the local GymQuest page. Supabase authenticates registration in the web app. */
final class NotificationBridge {
    private final MainActivity activity;
    private final SharedPreferences prefs;
    private final String installation;
    private boolean requesting;

    NotificationBridge(MainActivity activity) {
        this.activity = activity;
        prefs = PushService.preferences(activity);
        installation = prefs.getString("installation", UUID.randomUUID().toString());
        prefs.edit().putString("installation", installation).apply();
        PushService.channels(activity);
    }

    @JavascriptInterface
    public String installationId() {
        return installation;
    }

    @JavascriptInterface
    public String token() {
        return PushService.allowed(activity) ? prefs.getString("token", "") : "";
    }

    @JavascriptInterface
    public boolean allowed() {
        return PushService.allowed(activity);
    }

    @JavascriptInterface
    public void signIn(String userId) {
        activity.runOnUiThread(() -> {
            if (activity.isDestroyed() || userId == null || !userId.matches("[0-9a-f-]{36}")) return;
            if (!userId.equals(prefs.getString("account", ""))) {
                activity.getSystemService(NotificationManager.class).cancelAll();
                ReminderReceiver.clear(activity);
                prefs.edit().putString("account", userId).apply();
            }
            if (allowed()) {
                fetchToken();
            } else if (Build.VERSION.SDK_INT >= 33 && !prefs.getBoolean("asked", false)) {
                prefs.edit().putBoolean("asked", true).apply();
                activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 101);
            }
        });
    }

    void fetchToken() {
        if (!allowed() || requesting || !prefs.contains("account")) return;
        requesting = true;
        FirebaseMessaging messaging = FirebaseMessaging.getInstance();
        messaging.setAutoInitEnabled(true);
        messaging.getToken().addOnCompleteListener(task -> {
            requesting = false;
            if (task.isSuccessful()) {
                prefs.edit().putString("token", task.getResult()).apply();
            }
            activity.refreshNotifications();
        });
    }

    @JavascriptInterface
    public void signOut() {
        prefs.edit().remove("account").apply();
        ReminderReceiver.clear(activity);
        FirebaseMessaging.getInstance().setAutoInitEnabled(false);
        activity.getSystemService(NotificationManager.class).cancelAll();
    }

    @JavascriptInterface
    public boolean reminderEnabled(String kind) {
        return prefs.getBoolean(kind + "Reminder", true);
    }

    @JavascriptInterface
    public void setReminder(String kind, boolean enabled) {
        if (!"gym".equals(kind) && !"habit".equals(kind)) return;
        activity.runOnUiThread(() -> {
            prefs.edit().putBoolean(kind + "Reminder", enabled).apply();
            ReminderReceiver.schedule(activity);
            if (enabled && !allowed()) settings();
        });
    }

    @JavascriptInterface
    public void setReminderPlan(String userId, String plan) {
        activity.runOnUiThread(() -> {
            if (userId == null || !userId.equals(prefs.getString("account", ""))) return;
            if (plan == null || plan.equals(prefs.getString("plan", ""))) return;
            prefs.edit().putString("plan", plan).apply();
            ReminderReceiver.schedule(activity);
        });
    }

    @JavascriptInterface
    public void testSound() {
        if (allowed()) PushService.testSound(activity);
        else settings();
    }

    @JavascriptInterface
    public void settings() {
        activity.runOnUiThread(() -> activity.startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName())));
    }
}
