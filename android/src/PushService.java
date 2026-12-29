package app.gymquest.tracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;
import java.util.regex.Pattern;

public final class PushService extends FirebaseMessagingService {
    static final String OPEN = "app.gymquest.tracker.OPEN_NOTIFICATION";
    private static final Pattern UUID = Pattern.compile(
            "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");

    static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences("notifications", MODE_PRIVATE);
    }

    static boolean allowed(Context context) {
        return (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(
                android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
                && context.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    static void channels(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel("request", "Friend requests",
                NotificationManager.IMPORTANCE_DEFAULT));
        manager.createNotificationChannel(new NotificationChannel("message", "Messages",
                NotificationManager.IMPORTANCE_DEFAULT));
        manager.createNotificationChannel(new NotificationChannel("workout", "Shared workouts",
                NotificationManager.IMPORTANCE_HIGH));
    }

    static String destination(Intent intent, Context context) {
        if (intent == null || !OPEN.equals(intent.getAction())) return "";
        String account = intent.getStringExtra("recipient");
        if (account == null || !account.equals(preferences(context).getString("account", null))) return "";
        String room = intent.getStringExtra("room");
        return room != null && UUID.matcher(room).matches() ? "#friends/" + room : "#friends";
    }

    @Override
    public void onNewToken(String token) {
        preferences(this).edit().putString("token", token).apply();
    }

    @Override
    public void onMessageReceived(RemoteMessage message) {
        Map<String, String> data = message.getData();
        String recipient = data.get("recipient");
        String event = data.get("event");
        String room = data.get("room");
        String kind = data.get("kind");
        if (recipient == null || !recipient.equals(preferences(this).getString("account", null))
                || event == null || !UUID.matcher(event).matches()
                || room == null || !UUID.matcher(room).matches() || kind == null || !allowed(this)) return;

        String title;
        String text;
        switch (kind) {
            case "request":
                title = "New friend request";
                text = "Open Friends to respond.";
                break;
            case "message":
                title = "New message";
                text = "Open the conversation to read it.";
                break;
            case "workout":
                title = "Workout started";
                text = "Tap to join your friends.";
                break;
            default: return;
        }
        channels(this);
        Intent intent = new Intent(this, MainActivity.class)
                .setAction(OPEN)
                .setData(Uri.parse("gymquest://notification/" + event))
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("recipient", recipient);
        if (!kind.equals("request")) intent.putExtra("room", room);
        PendingIntent tap = PendingIntent.getActivity(this, 0, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(this, kind)
                .setSmallIcon(R.drawable.notification)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(tap)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true)
                .build();
        try {
            getSystemService(NotificationManager.class).notify(event, 1, notification);
        } catch (SecurityException ignored) {
            // The user can revoke notification permission while a message is arriving.
        }
    }
}
