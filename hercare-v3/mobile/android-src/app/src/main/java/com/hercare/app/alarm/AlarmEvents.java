package com.hercare.app.alarm;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Taken / snoozed / missed actions, kept until the web app syncs them to the server. */
public final class AlarmEvents {
    private static final String PREFS = "hercare_alarm_events";
    private static final String KEY = "events";

    private AlarmEvents() {}

    public static synchronized void record(Context c, String id, String action) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray arr = new JSONArray(p.getString(KEY, "[]"));
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("action", action);
            o.put("at", System.currentTimeMillis());
            arr.put(o);
            while (arr.length() > 200) arr.remove(0);
            p.edit().putString(KEY, arr.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    public static synchronized JSONArray drain(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray arr;
        try {
            arr = new JSONArray(p.getString(KEY, "[]"));
        } catch (JSONException e) {
            arr = new JSONArray();
        }
        p.edit().putString(KEY, "[]").apply();
        return arr;
    }
}
