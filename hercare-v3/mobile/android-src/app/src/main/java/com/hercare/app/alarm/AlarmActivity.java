package com.hercare.app.alarm;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.text.DateFormat;
import java.util.Date;

/** Full-screen ringing screen, shown over the lock screen like a phone clock alarm. */
public class AlarmActivity extends Activity {
    private String id;
    private final BroadcastReceiver closer = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            finish();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        id = getIntent().getStringExtra(AlarmScheduler.EXTRA_ID);
        JSONObject spec = AlarmScheduler.find(this, id);
        if (spec == null) spec = new JSONObject();
        boolean medicine = "medicine".equals(spec.optString("kind"));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(28), dp(48), dp(28), dp(48));
        root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.parseColor("#B9507B"), Color.parseColor("#7864A8")}));

        root.addView(text("⏰", 56, false));
        root.addView(text(DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date()), 64, true));
        root.addView(text(spec.optString("title", "HerCare reminder"), 26, true));
        root.addView(text(spec.optString("body", ""), 17, false));

        root.addView(button(medicine ? "Taken ✓" : "Done ✓", true, AlarmRingService.ACTION_TAKEN));
        root.addView(button("Snooze " + spec.optInt("snoozeMinutes", 10) + " min", false, AlarmRingService.ACTION_SNOOZE));
        root.addView(button("Dismiss", false, AlarmRingService.ACTION_DISMISS));
        setContentView(root);

        ContextCompat.registerReceiver(this, closer, new IntentFilter(AlarmRingService.ACTION_CLOSE_SCREEN), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(6), 0, dp(6));
        return t;
    }

    private Button button(String label, boolean primary, String action) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(18);
        b.setTextColor(primary ? Color.parseColor("#B9507B") : Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(16));
        if (primary) bg.setColor(Color.WHITE);
        else {
            bg.setColor(Color.TRANSPARENT);
            bg.setStroke(dp(1), Color.parseColor("#CCFFFFFF"));
        }
        b.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(56));
        lp.topMargin = dp(14);
        b.setLayoutParams(lp);
        b.setOnClickListener(v -> {
            startService(new Intent(this, AlarmRingService.class).setAction(action).putExtra(AlarmScheduler.EXTRA_ID, id));
            finish();
        });
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onBackPressed() {
        // Like a clock alarm: choose Taken, Snooze or Dismiss.
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(closer);
        } catch (IllegalArgumentException ignored) {
        }
        super.onDestroy();
    }
}
