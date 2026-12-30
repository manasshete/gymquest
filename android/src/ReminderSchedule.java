package app.gymquest.tracker;

import java.time.ZonedDateTime;

final class ReminderSchedule {
    static ZonedDateTime next(ZonedDateTime now) {
        ZonedDateTime slot = now.toLocalDate().atTime(8, 0).atZone(now.getZone());
        for (int hour = 8; hour <= 20; hour += 4) {
            if (slot.isAfter(now)) return slot;
            slot = slot.plusHours(4);
        }
        return now.toLocalDate().plusDays(1).atTime(8, 0).atZone(now.getZone());
    }

    static boolean due(ZonedDateTime now, long scheduled) {
        long delay = now.toInstant().toEpochMilli() - scheduled;
        return delay >= 0 && delay < 2 * 60 * 60 * 1000 && now.getHour() >= 8 && now.getHour() < 22;
    }
}
