package app.gymquest.tracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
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
        createChannel(context, manager, "request", "Friend requests", NotificationManager.IMPORTANCE_DEFAULT);
        createChannel(context, manager, "message", "Messages", NotificationManager.IMPORTANCE_DEFAULT);
        createCallChannel(context, manager);
        createChannel(context, manager, "workout", "Shared workouts", NotificationManager.IMPORTANCE_HIGH);
        createChannel(context, manager, "reminders", "Workout and habit reminders", NotificationManager.IMPORTANCE_DEFAULT);
    }

    private static void createChannel(Context context, NotificationManager manager, String kind,
            String title, int importance) {
        String id = kind + "_chime";
        if (manager.getNotificationChannel(id) != null) return;
        NotificationChannel old = manager.getNotificationChannel(kind);
        // Android keeps channel settings after an update. Migrate only untouched defaults.
        if (old != null && (old.getImportance() != importance
                || !RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION).equals(old.getSound())
                || (Build.VERSION.SDK_INT >= 29 && old.hasUserSetImportance())
                || (Build.VERSION.SDK_INT >= 30 && old.hasUserSetSound()))) return;

        NotificationChannel channel = new NotificationChannel(id, title, importance);
        AudioAttributes attributes = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        // Use a resource name so the URI survives changes to numeric IDs between builds.
        Uri sound = Uri.parse("android.resource://" + context.getPackageName() + "/raw/gymquest_chime");
        channel.setSound(sound, attributes);
        manager.createNotificationChannel(channel);
        if (old != null) manager.deleteNotificationChannel(kind);
    }

    private static final String RING_CHANNEL = "call_ringtone_v2";
    private static final String RING_PREFIX = "ring:";
    private static final long RING_MAX_MS = 60000L;

    private static void createCallChannel(Context context, NotificationManager manager) {
        if (manager.getNotificationChannel(RING_CHANNEL) != null) return;
        NotificationChannel old = manager.getNotificationChannel("call_chime");
        Uri chime = Uri.parse("android.resource://" + context.getPackageName() + "/raw/gymquest_chime");
        if (old == null) {
            old = manager.getNotificationChannel("call");
            chime = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        }
        // Respect a muted, customized or blocked channel instead of circumventing user settings.
        if (old != null && (old.getImportance() != NotificationManager.IMPORTANCE_HIGH
                || !chime.equals(old.getSound())
                || (Build.VERSION.SDK_INT >= 29 && old.hasUserSetImportance())
                || (Build.VERSION.SDK_INT >= 30 && old.hasUserSetSound()))) return;
        NotificationChannel channel = new NotificationChannel(RING_CHANNEL,
                "Incoming calls (ringtone)", NotificationManager.IMPORTANCE_HIGH);
        channel.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        manager.createNotificationChannel(channel);
    }

    // Record the invitation once, even if push and the foreground poll arrive in either order.
    // A stop message also records a tombstone so a late ringing push cannot restart the sound.
    private static synchronized boolean rememberRing(Context context, String id) {
        SharedPreferences prefs = preferences(context);
        long now = System.currentTimeMillis();
        SharedPreferences.Editor edit = prefs.edit();
        for (Map.Entry<String, ?> e : prefs.getAll().entrySet()) {
            if (e.getKey().startsWith(RING_PREFIX) && e.getValue() instanceof Long
                    && (Long)e.getValue() <= now) edit.remove(e.getKey());
        }
        boolean fresh = prefs.getLong(RING_PREFIX + id, 0) <= now;
        edit.putLong(RING_PREFIX + id, now + 120000L).apply();
        return fresh;
    }

    static synchronized void stopCall(Context context, String account, String call) {
        if (!validCall(context, account, call)) return;
        rememberRing(context, call);
        context.getSystemService(NotificationManager.class).cancel(call, 1);
    }

    private static boolean validCall(Context context, String account, String call) {
        return account != null && account.equals(preferences(context).getString("account", null))
                && call != null && UUID.matcher(call).matches();
    }

    static synchronized void ringCall(Context context, String account, String call, String room,
            long expires) {
        if (!validCall(context, account, call) || room == null || !UUID.matcher(room).matches()
                || !allowed(context)) return;
        long remaining = Math.min(RING_MAX_MS, expires - System.currentTimeMillis());
        if (remaining <= 0 || !rememberRing(context, call)) return;
        channels(context);
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        NotificationChannel ringChannel = manager.getNotificationChannel(RING_CHANNEL);
        String channel = ringChannel != null ? RING_CHANNEL : channelId(manager, "call");
        Intent intent = new Intent(context, MainActivity.class).setAction(OPEN)
                .setData(Uri.parse("gymquest://notification/" + call))
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("recipient", account).putExtra("room", room);
        PendingIntent tap = PendingIntent.getActivity(context, 0, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification ringing = new Notification.Builder(context, channel)
                .setSmallIcon(R.drawable.notification)
                .setContentTitle("Incoming GymQuest call")
                .setContentText("Tap to answer or decline.")
                .setContentIntent(tap)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setCategory(Notification.CATEGORY_CALL)
                .setTimeoutAfter(remaining)
                .setAutoCancel(true)
                .build();
        // The platform owns ringtone playback, DND, silent mode and user channel settings.
        // On customized legacy channels keep the user's existing notification behavior.
        if (ringChannel != null) ringing.flags |= Notification.FLAG_INSISTENT;
        post(manager, call, ringing);
    }

    private static String channelId(NotificationManager manager, String kind) {
        if ("call".equals(kind) && manager.getNotificationChannel(RING_CHANNEL) != null) return RING_CHANNEL;
        String id = kind + "_chime";
        return manager.getNotificationChannel(id) != null ? id : kind;
    }

    static void testSound(Context context) {
        if (!allowed(context)) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        String channel = channelId(manager, "message");
        Notification test = new Notification.Builder(context, channel)
                .setSmallIcon(R.drawable.notification)
                .setContentTitle("GymQuest sound test")
                .setContentText("This is how message notifications sound.")
                .setTimeoutAfter(5000)
                .setAutoCancel(true)
                .build();
        post(manager, "sound-test", test);
    }

    static void post(NotificationManager manager, String tag, Notification notification) {
        try {
            manager.notify(tag, 1, notification);
        } catch (SecurityException ignored) {
            // The user can revoke notification permission while a message is arriving.
        }
    }

    static String destination(Intent intent, Context context) {
        if (intent == null || !OPEN.equals(intent.getAction())) return "";
        String account = intent.getStringExtra("recipient");
        if (account == null || !account.equals(preferences(context).getString("account", null))) return "";
        String reminder = intent.getStringExtra("reminder");
        if ("focus".equals(reminder)) return "#focus";
        if ("dashboard".equals(reminder)) return "#dashboard";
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
                || room == null || !UUID.matcher(room).matches() || kind == null) return;
        String call = data.get("call");
        if ("call_stop".equals(kind)) {
            stopCall(this, recipient, call);
            return;
        }
        if (!allowed(this)) return;
        if ("call".equals(kind) && call != null) {
            try {
                ringCall(this, recipient, call, room, Long.parseLong(data.get("expires")));
            } catch (NumberFormatException ignored) { }
            return;
        }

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
            case "call":
                title = "Incoming GymQuest call";
                text = "Tap to answer or decline.";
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
        NotificationManager manager = getSystemService(NotificationManager.class);
        Notification.Builder builder = new Notification.Builder(this, channelId(manager, kind))
                .setSmallIcon(R.drawable.notification)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(tap)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true);
        if ("call".equals(kind)) builder.setCategory(Notification.CATEGORY_CALL).setTimeoutAfter(45000);
        post(manager, event, builder.build());
    }
}
