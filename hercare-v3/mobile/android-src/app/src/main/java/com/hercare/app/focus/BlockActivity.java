package com.hercare.app.focus;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Locale;

/** Shown over a blocked app during a focus session. */
public class BlockActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView countdown;
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            long left = FocusState.endsAt(BlockActivity.this) - System.currentTimeMillis();
            if (left <= 0) {
                countdown.setText("Focus done! Your apps are unlocked 🎉");
                handler.postDelayed(BlockActivity.this::finish, 1500);
                return;
            }
            long s = left / 1000;
            countdown.setText(String.format(Locale.getDefault(), "%02d:%02d left", s / 60, s % 60));
            handler.postDelayed(this, 1000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String blocked = appLabel(getIntent().getStringExtra("blockedPackage"));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(28), dp(48), dp(28), dp(48));
        root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.parseColor("#3B2C4A"), Color.parseColor("#6B4A7E")}));

        root.addView(text("🌸", 56, false));
        root.addView(text("Not now", 34, true));
        root.addView(text(blocked + " is blocked while you focus on " + FocusState.title(this) + ".", 18, false));
        countdown = text("", 44, true);
        root.addView(countdown);
        root.addView(text("You've got this. It'll be here when you're done.", 16, false));
        root.addView(button("Back to HerCare", true, () -> {
            Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
            if (open != null) startActivity(open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
        }));
        root.addView(button("Go to home screen", false, this::goHome));
        setContentView(root);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!FocusState.isActive(this)) {
            finish();
            return;
        }
        handler.post(tick);
    }

    @Override
    protected void onPause() {
        handler.removeCallbacks(tick);
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        goHome();
    }

    private void goHome() {
        startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }

    private String appLabel(String pkg) {
        if (pkg == null) return "This app";
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
            return pm.getApplicationLabel(info).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return "This app";
        }
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(8), 0, dp(8));
        return t;
    }

    private Button button(String label, boolean primary, Runnable onClick) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(17);
        b.setTextColor(primary ? Color.parseColor("#3B2C4A") : Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(16));
        if (primary) bg.setColor(Color.WHITE);
        else {
            bg.setColor(Color.TRANSPARENT);
            bg.setStroke(dp(1), Color.parseColor("#88FFFFFF"));
        }
        b.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(54));
        lp.topMargin = dp(14);
        b.setLayoutParams(lp);
        b.setOnClickListener(v -> onClick.run());
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
