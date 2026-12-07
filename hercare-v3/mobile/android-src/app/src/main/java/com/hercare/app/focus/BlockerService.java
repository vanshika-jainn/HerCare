package com.hercare.app.focus;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.view.accessibility.AccessibilityEvent;

/**
 * Watches which app comes to the front. During a focus session, opening a blocked app
 * sends the user home and puts HerCare's block screen on top (how Regain-style blockers work).
 * It only reads the package name of the app in front, never screen content.
 */
public class BlockerService extends AccessibilityService {
    private long lastBlock = 0;

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
        CharSequence pkgSeq = event.getPackageName();
        if (pkgSeq == null) return;
        String pkg = pkgSeq.toString();
        if (pkg.equals(getPackageName())) return;
        if (!FocusState.isActive(this)) return;
        if (!FocusState.blocked(this).contains(pkg)) return;

        long now = System.currentTimeMillis();
        if (now - lastBlock < 800) return;
        lastBlock = now;
        FocusState.addAttempt(this);

        performGlobalAction(GLOBAL_ACTION_HOME);
        Intent block = new Intent(this, BlockActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION)
                .putExtra("blockedPackage", pkg);
        startActivity(block);
    }

    @Override
    public void onInterrupt() {
    }
}
