package com.hercare.app;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.hercare.app.alarm.AlarmEvents;
import com.hercare.app.alarm.AlarmScheduler;
import com.hercare.app.focus.BlockerService;
import com.hercare.app.focus.FocusState;

import org.json.JSONArray;
import org.json.JSONException;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** JavaScript bridge: window.Capacitor.Plugins.HerCareNative */
@CapacitorPlugin(
        name = "HerCareNative",
        permissions = {@Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS})}
)
public class HerCareNativePlugin extends Plugin {
    private Ringtone preview;

    /* ---------------- alarms ---------------- */

    @PluginMethod
    public void scheduleAlarms(PluginCall call) {
        JSArray input = call.getArray("alarms", new JSArray());
        JSONArray specs = new JSONArray();
        try {
            for (int i = 0; i < input.length(); i++) specs.put(input.getJSONObject(i));
        } catch (JSONException e) {
            call.reject("Invalid alarm list");
            return;
        }
        AlarmScheduler.saveAndSchedule(getContext(), specs);
        JSObject r = new JSObject();
        r.put("scheduled", specs.length());
        r.put("exact", AlarmScheduler.canExact(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void listRingtones(PluginCall call) {
        JSArray list = new JSArray();
        RingtoneManager rm = new RingtoneManager(getContext());
        rm.setType(RingtoneManager.TYPE_ALARM | RingtoneManager.TYPE_RINGTONE);
        Cursor cursor = rm.getCursor();
        Set<String> seen = new HashSet<>();
        while (cursor != null && cursor.moveToNext()) {
            Uri uri = rm.getRingtoneUri(cursor.getPosition());
            String title = cursor.getString(RingtoneManager.TITLE_COLUMN_INDEX);
            if (uri == null || title == null || !seen.add(uri.toString())) continue;
            JSObject o = new JSObject();
            o.put("title", title);
            o.put("uri", uri.toString());
            list.put(o);
        }
        JSObject r = new JSObject();
        r.put("ringtones", list);
        call.resolve(r);
    }

    @PluginMethod
    public void previewRingtone(PluginCall call) {
        stopPreviewInternal();
        String value = call.getString("uri", "default");
        Uri uri = "default".equals(value)
                ? RingtoneManager.getActualDefaultRingtoneUri(getContext(), RingtoneManager.TYPE_ALARM)
                : Uri.parse(value);
        if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        preview = RingtoneManager.getRingtone(getContext(), uri);
        if (preview != null) {
            if (Build.VERSION.SDK_INT >= 28) {
                preview.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            }
            preview.play();
        }
        call.resolve();
    }

    @PluginMethod
    public void stopPreview(PluginCall call) {
        stopPreviewInternal();
        call.resolve();
    }

    private void stopPreviewInternal() {
        if (preview != null && preview.isPlaying()) preview.stop();
        preview = null;
    }

    @PluginMethod
    public void checkAlarmPermissions(PluginCall call) {
        boolean notifications = NotificationManagerCompat.from(getContext()).areNotificationsEnabled()
                && (Build.VERSION.SDK_INT < 33
                || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
        boolean fullScreen = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = getContext().getSystemService(NotificationManager.class);
            fullScreen = nm != null && nm.canUseFullScreenIntent();
        }
        JSObject r = new JSObject();
        r.put("notifications", notifications);
        r.put("exactAlarm", AlarmScheduler.canExact(getContext()));
        r.put("fullScreen", fullScreen);
        call.resolve(r);
    }

    @PluginMethod
    public void requestAlarmPermission(PluginCall call) {
        String which = call.getString("which", "notifications");
        String pkg = getContext().getPackageName();
        Intent intent = null;
        if ("notifications".equals(which)) {
            if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissionForAlias("notifications", call, "notificationPermissionResult");
                return;
            }
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
        } else if ("exactAlarm".equals(which) && Build.VERSION.SDK_INT >= 31) {
            intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + pkg));
        } else if ("fullScreen".equals(which) && Build.VERSION.SDK_INT >= 34) {
            intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + pkg));
        }
        if (intent != null) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        call.resolve();
    }

    @PermissionCallback
    private void notificationPermissionResult(PluginCall call) {
        checkAlarmPermissions(call);
    }

    @PluginMethod
    public void getAlarmEvents(PluginCall call) {
        JSONArray events = AlarmEvents.drain(getContext());
        JSArray out = new JSArray();
        for (int i = 0; i < events.length(); i++) out.put(events.opt(i));
        JSObject r = new JSObject();
        r.put("events", out);
        call.resolve(r);
    }

    /* ---------------- focus + app blocker ---------------- */

    @PluginMethod
    public void isBlockerEnabled(PluginCall call) {
        String enabled = Settings.Secure.getString(getContext().getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        String me = getContext().getPackageName() + "/" + BlockerService.class.getName();
        boolean on = enabled != null && enabled.toLowerCase().contains(me.toLowerCase());
        JSObject r = new JSObject();
        r.put("enabled", on);
        call.resolve(r);
    }

    @PluginMethod
    public void openBlockerSettings(PluginCall call) {
        getContext().startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        call.resolve();
    }

    @PluginMethod
    public void listApps(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> infos = pm.queryIntentActivities(main, 0);
        List<JSObject> apps = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        String me = getContext().getPackageName();
        for (ResolveInfo ri : infos) {
            String pkg = ri.activityInfo.packageName;
            if (pkg.equals(me) || !seen.add(pkg)) continue;
            JSObject o = new JSObject();
            o.put("packageName", pkg);
            o.put("label", ri.loadLabel(pm).toString());
            apps.add(o);
        }
        apps.sort((a, b) -> a.getString("label", "").compareToIgnoreCase(b.getString("label", "")));
        JSArray arr = new JSArray();
        for (JSObject o : apps) arr.put(o);
        JSObject r = new JSObject();
        r.put("apps", arr);
        call.resolve(r);
    }

    @PluginMethod
    public void startFocus(PluginCall call) {
        Double endsAt = call.getDouble("endsAt");
        if (endsAt == null) {
            call.reject("endsAt is required");
            return;
        }
        Set<String> blocked = new HashSet<>();
        JSArray arr = call.getArray("blocked", new JSArray());
        for (int i = 0; i < arr.length(); i++) {
            String p = arr.optString(i, null);
            if (p != null) blocked.add(p);
        }
        FocusState.start(getContext(), endsAt.longValue(), call.getString("title", "your focus session"), blocked);
        call.resolve();
    }

    @PluginMethod
    public void stopFocus(PluginCall call) {
        FocusState.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void focusStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("active", FocusState.isActive(getContext()));
        r.put("endsAt", FocusState.endsAt(getContext()));
        r.put("attempts", FocusState.attempts(getContext()));
        call.resolve(r);
    }
}
