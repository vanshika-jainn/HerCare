package com.hercare.app.alarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import org.json.JSONObject;

/** Rings the alarm: loops the chosen ringtone, vibrates, and shows a full-screen alarm with Snooze / Taken. */
public class AlarmRingService extends Service {
    public static final String ACTION_RING = "com.hercare.app.ALARM_RING";
    public static final String ACTION_SNOOZE = "com.hercare.app.ALARM_SNOOZE";
    public static final String ACTION_TAKEN = "com.hercare.app.ALARM_TAKEN";
    public static final String ACTION_DISMISS = "com.hercare.app.ALARM_DISMISS";
    public static final String ACTION_CLOSE_SCREEN = "com.hercare.app.ALARM_CLOSE_SCREEN";
    private static final String CHANNEL = "hercare_alarms";
    private static final int NOTIFICATION_ID = 4242;
    private static final long RING_FOR_MS = 2 * 60 * 1000L;

    private MediaPlayer player;
    private Vibrator vibrator;
    private String currentId;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable timeout = () -> finish("missed");

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        String id = intent != null ? intent.getStringExtra(AlarmScheduler.EXTRA_ID) : null;
        if (id == null) id = currentId;

        if (ACTION_RING.equals(action) && id != null) {
            startRinging(id);
        } else if (ACTION_SNOOZE.equals(action) && id != null) {
            AlarmScheduler.snooze(this, id);
            finish("snoozed");
        } else if (ACTION_TAKEN.equals(action)) {
            finish("taken");
        } else if (ACTION_DISMISS.equals(action)) {
            finish("dismissed");
        } else if (currentId == null) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void startRinging(String id) {
        if (currentId != null) stopSound();
        currentId = id;
        JSONObject spec = AlarmScheduler.find(this, id);
        if (spec == null) spec = new JSONObject();

        createChannel();
        Notification n = buildNotification(id, spec);
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, n);
        }
        playSound(spec.optString("ringtone", "default"));
        if (spec.optBoolean("vibrate", true)) startVibration();
        handler.removeCallbacks(timeout);
        handler.postDelayed(timeout, RING_FOR_MS);
    }

    private PendingIntent serviceIntent(String action, String id, int code) {
        Intent i = new Intent(this, AlarmRingService.class).setAction(action).putExtra(AlarmScheduler.EXTRA_ID, id);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification buildNotification(String id, JSONObject spec) {
        Intent full = new Intent(this, AlarmActivity.class)
                .putExtra(AlarmScheduler.EXTRA_ID, id)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        PendingIntent fullPi = PendingIntent.getActivity(this, 1, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        int snooze = spec.optInt("snoozeMinutes", 10);
        boolean medicine = "medicine".equals(spec.optString("kind"));

        return new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(spec.optString("title", "HerCare reminder"))
                .setContentText(spec.optString("body", "Reminder"))
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setFullScreenIntent(fullPi, true)
                .setContentIntent(fullPi)
                .addAction(0, "Snooze " + snooze + " min", serviceIntent(ACTION_SNOOZE, id, 2))
                .addAction(0, medicine ? "Taken" : "Done", serviceIntent(ACTION_TAKEN, id, 3))
                .build();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Alarms and medicine reminders", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Rings for your HerCare reminders");
        ch.setSound(null, null);          // the service plays the chosen ringtone itself
        ch.enableVibration(false);         // and vibrates itself
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    private void playSound(String ringtone) {
        Uri uri = null;
        if (ringtone != null && !ringtone.isEmpty() && !"default".equals(ringtone)) uri = Uri.parse(ringtone);
        if (uri == null) uri = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM);
        if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (!startPlayer(uri)) startPlayer(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
    }

    private boolean startPlayer(Uri uri) {
        if (uri == null) return false;
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            player.setDataSource(this, uri);
            player.setLooping(true);
            player.prepare();
            player.start();
            return true;
        } catch (Exception e) {
            if (player != null) {
                player.release();
                player = null;
            }
            return false;
        }
    }

    private void startVibration() {
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager vm = getSystemService(VibratorManager.class);
            vibrator = vm != null ? vm.getDefaultVibrator() : null;
        } else {
            vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        }
        if (vibrator == null || !vibrator.hasVibrator()) return;
        long[] pattern = {0, 800, 400, 800, 400};
        if (Build.VERSION.SDK_INT >= 26) {
            AudioAttributes attrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
            vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), attrs);
        } else {
            vibrator.vibrate(pattern, 0);
        }
    }

    private void stopSound() {
        if (player != null) {
            try {
                player.stop();
            } catch (IllegalStateException ignored) {
            }
            player.release();
            player = null;
        }
        if (vibrator != null) {
            vibrator.cancel();
            vibrator = null;
        }
    }

    private void finish(String action) {
        if (currentId != null) AlarmEvents.record(this, currentId, action);
        currentId = null;
        handler.removeCallbacks(timeout);
        stopSound();
        sendBroadcast(new Intent(ACTION_CLOSE_SCREEN).setPackage(getPackageName()));
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(timeout);
        stopSound();
        super.onDestroy();
    }
}
