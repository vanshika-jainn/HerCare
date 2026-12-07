package com.hercare.app.alarm;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** Stores alarm definitions and schedules them with AlarmManager (survives app close; BootReceiver restores after restart). */
public final class AlarmScheduler {
    public static final String ACTION_FIRE = "com.hercare.app.ALARM_FIRE";
    public static final String EXTRA_ID = "id";
    public static final String EXTRA_SNOOZE = "snooze";
    private static final String PREFS = "hercare_alarms";
    private static final String KEY = "specs";

    private AlarmScheduler() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static JSONArray load(Context c) {
        try {
            return new JSONArray(prefs(c).getString(KEY, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    public static JSONObject find(Context c, String id) {
        JSONArray all = load(c);
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o != null && id != null && id.equals(o.optString("id"))) return o;
        }
        return null;
    }

    /** Replaces all alarms with the given list. */
    public static void saveAndSchedule(Context c, JSONArray specs) {
        JSONArray old = load(c);
        for (int i = 0; i < old.length(); i++) {
            JSONObject o = old.optJSONObject(i);
            if (o != null) cancel(c, o.optString("id"));
        }
        prefs(c).edit().putString(KEY, specs.toString()).apply();
        scheduleAll(c);
    }

    public static void scheduleAll(Context c) {
        JSONArray all = load(c);
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o != null) scheduleNext(c, o);
        }
    }

    public static void scheduleNext(Context c, JSONObject spec) {
        Long at = nextTrigger(spec, System.currentTimeMillis() + 30_000L);
        if (at != null) setAlarm(c, spec.optString("id"), at, false);
    }

    /** Next ring time after `after`. days uses Calendar.DAY_OF_WEEK (1 = Sunday … 7 = Saturday); empty = one-time on `date`. */
    static Long nextTrigger(JSONObject spec, long after) {
        int hour = spec.optInt("hour", 8);
        int minute = spec.optInt("minute", 0);
        JSONArray days = spec.optJSONArray("days");

        if (days == null || days.length() == 0) {
            if (spec.isNull("date")) return null;
            try {
                Date d = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(spec.optString("date"));
                if (d == null) return null;
                Calendar cal = Calendar.getInstance();
                cal.setTime(d);
                cal.set(Calendar.HOUR_OF_DAY, hour);
                cal.set(Calendar.MINUTE, minute);
                cal.set(Calendar.SECOND, 0);
                cal.set(Calendar.MILLISECOND, 0);
                return cal.getTimeInMillis() > after ? cal.getTimeInMillis() : null;
            } catch (ParseException e) {
                return null;
            }
        }

        Calendar base = Calendar.getInstance();
        base.setTimeInMillis(after);
        for (int i = 0; i <= 7; i++) {
            Calendar d = (Calendar) base.clone();
            d.add(Calendar.DAY_OF_YEAR, i);
            d.set(Calendar.HOUR_OF_DAY, hour);
            d.set(Calendar.MINUTE, minute);
            d.set(Calendar.SECOND, 0);
            d.set(Calendar.MILLISECOND, 0);
            if (contains(days, d.get(Calendar.DAY_OF_WEEK)) && d.getTimeInMillis() > after) return d.getTimeInMillis();
        }
        return null;
    }

    private static boolean contains(JSONArray arr, int value) {
        for (int i = 0; i < arr.length(); i++) if (arr.optInt(i, -1) == value) return true;
        return false;
    }

    private static PendingIntent firePending(Context c, String id, boolean snooze) {
        Intent i = new Intent(c, AlarmReceiver.class)
                .setAction(ACTION_FIRE)
                .putExtra(EXTRA_ID, id)
                .putExtra(EXTRA_SNOOZE, snooze);
        int requestCode = id.hashCode() * 2 + (snooze ? 1 : 0);
        return PendingIntent.getBroadcast(c, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static boolean canExact(Context c) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = c.getSystemService(AlarmManager.class);
        return am != null && am.canScheduleExactAlarms();
    }

    public static void setAlarm(Context c, String id, long at, boolean snooze) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent op = firePending(c, id, snooze);
        if (canExact(c)) {
            // Alarm-clock alarms ring on time even in Doze and show the alarm icon in the status bar.
            Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            PendingIntent show = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), op);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op);
        }
    }

    public static void cancel(Context c, String id) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null || id == null) return;
        am.cancel(firePending(c, id, false));
        am.cancel(firePending(c, id, true));
    }

    public static void snooze(Context c, String id) {
        JSONObject spec = find(c, id);
        int minutes = spec != null ? spec.optInt("snoozeMinutes", 10) : 10;
        setAlarm(c, id, System.currentTimeMillis() + minutes * 60_000L, true);
    }
}
