package com.hercare.app.alarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

import org.json.JSONObject;

/** Called by AlarmManager at the alarm time: schedules the next repeat and starts ringing. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String id = intent.getStringExtra(AlarmScheduler.EXTRA_ID);
        JSONObject spec = AlarmScheduler.find(context, id);
        if (spec == null) return;
        if (!intent.getBooleanExtra(AlarmScheduler.EXTRA_SNOOZE, false)) {
            AlarmScheduler.scheduleNext(context, spec);
        }
        Intent ring = new Intent(context, AlarmRingService.class)
                .setAction(AlarmRingService.ACTION_RING)
                .putExtra(AlarmScheduler.EXTRA_ID, id);
        ContextCompat.startForegroundService(context, ring);
    }
}
