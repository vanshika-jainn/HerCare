package com.hercare.app.focus;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.HashSet;
import java.util.Set;

/** The running focus session, shared between the plugin, the blocker service and the block screen. */
public final class FocusState {
    private static final String PREFS = "hercare_focus";

    private FocusState() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static void start(Context c, long endsAt, String title, Set<String> blocked) {
        prefs(c).edit()
                .putLong("endsAt", endsAt)
                .putString("title", title)
                .putStringSet("blocked", new HashSet<>(blocked))
                .putInt("attempts", 0)
                .apply();
    }

    public static void stop(Context c) {
        prefs(c).edit().remove("endsAt").remove("blocked").apply();
    }

    public static long endsAt(Context c) {
        return prefs(c).getLong("endsAt", 0);
    }

    public static boolean isActive(Context c) {
        return endsAt(c) > System.currentTimeMillis();
    }

    public static String title(Context c) {
        return prefs(c).getString("title", "your focus session");
    }

    public static Set<String> blocked(Context c) {
        return prefs(c).getStringSet("blocked", new HashSet<>());
    }

    public static int attempts(Context c) {
        return prefs(c).getInt("attempts", 0);
    }

    public static void addAttempt(Context c) {
        prefs(c).edit().putInt("attempts", attempts(c) + 1).apply();
    }
}
