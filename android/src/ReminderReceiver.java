package app.gymquest.tracker;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.time.ZonedDateTime;
import org.json.JSONException;
import org.json.JSONObject;

public final class ReminderReceiver extends BroadcastReceiver {
    private static final String ALARM = "app.gymquest.tracker.REMINDER";
    private static final String TAG = "daily-reminder";

    static void clear(Context context) {
        PushService.preferences(context).edit().remove("plan").remove("nextReminder").apply();
        schedule(context);
    }

    static void schedule(Context context) {
        SharedPreferences prefs = PushService.preferences(context);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent alarm = PendingIntent.getBroadcast(context, 0,
                new Intent(context, ReminderReceiver.class).setAction(ALARM), PendingIntent.FLAG_IMMUTABLE);
        boolean enabled = prefs.contains("account") && prefs.contains("plan")
                && (prefs.getBoolean("gymReminder", true) || prefs.getBoolean("habitReminder", true));
        if (!enabled || !PushService.allowed(context)) {
            alarms.cancel(alarm);
            prefs.edit().remove("nextReminder").apply();
            context.getSystemService(NotificationManager.class).cancel(TAG, 1);
            return;
        }
        long next = ReminderSchedule.next(ZonedDateTime.now()).toInstant().toEpochMilli();
        prefs.edit().putLong("nextReminder", next).apply();
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, alarm);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        SharedPreferences prefs = PushService.preferences(context);
        ZonedDateTime now = ZonedDateTime.now();
        long scheduled = prefs.getLong("nextReminder", 0);
        schedule(context);
        if (!ALARM.equals(intent.getAction()) || !ReminderSchedule.due(now, scheduled)
                || !PushService.allowed(context) || !prefs.contains("account")) return;
        try {
            JSONObject plan = new JSONObject(prefs.getString("plan", "{}"));
            String day = now.toLocalDate().toString();
            boolean training = plan.getJSONArray("week").getBoolean(now.getDayOfWeek().getValue() - 1);
            boolean gym = prefs.getBoolean("gymReminder", true)
                    && plan.getJSONObject("swaps").optBoolean(day, training)
                    && !day.equals(plan.optString("workoutDone"));
            boolean habit = prefs.getBoolean("habitReminder", true) && plan.optBoolean("habitActive")
                    && !day.equals(plan.optString("habitDone"));
            if (gym || habit) notify(context, prefs.getString("account", ""), gym, habit);
        } catch (JSONException ignored) {
            // Wait for the next app sync if an older install has an incomplete plan.
        }
    }

    private static void notify(Context context, String account, boolean gym, boolean habit) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        String title = gym && habit ? "Workout and habit check-in"
                : gym ? "Time for your workout" : "Habit check-in";
        String text = gym && habit ? "Open GymQuest to see today’s plan and check in."
                : gym ? "Your planned workout is ready." : "How’s your habit goal going today?";
        Intent intent = new Intent(context, MainActivity.class).setAction(PushService.OPEN)
                .putExtra("recipient", account)
                .putExtra("reminder", gym ? "dashboard" : "focus")
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(context, 1, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(context, "reminders_chime")
                .setSmallIcon(R.drawable.notification)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(tap)
                .setAutoCancel(true)
                .setTimeoutAfter(2 * 60 * 60 * 1000)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .build();
        PushService.post(manager, TAG, notification);
    }
}
