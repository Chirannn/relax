package com.relax.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.widget.TextView;
import android.widget.Toast;

// Main thread only. The view never owns the Activity or the player.
final class RelaxBubble extends TextView {
    private static RelaxBubble visible;
    private final SharedPreferences prefs;
    private final WindowManager windows;
    private final WindowManager.LayoutParams frame;
    private final int size, gap, slop;
    private int maxX, maxY, originX, originY;
    private float downX, downY;
    private boolean dragged;

    static SharedPreferences preferences(Context ctx) {
        return ctx.getSharedPreferences("relax_bubble", Context.MODE_PRIVATE);
    }

    static boolean allowed(Context ctx) {
        return Build.VERSION.SDK_INT >= 26 && Settings.canDrawOverlays(ctx);
    }

    static void show(Activity owner) {
        if (visible != null || owner.isFinishing() || owner.isChangingConfigurations()
                || owner.isDestroyed() || !preferences(owner).getBoolean("enabled", false)
                || !allowed(owner)) return;
        try {
            RelaxBubble bubble = new RelaxBubble(owner.getApplicationContext());
            bubble.windows.addView(bubble, bubble.frame);
            visible = bubble;
        } catch (RuntimeException error) {
            Log.w("RELAX_BUBBLE", "Overlay unavailable", error);
        }
    }

    static void hide() {
        RelaxBubble old = visible;
        visible = null;
        if (old != null) {
            try { old.windows.removeViewImmediate(old); }
            catch (IllegalArgumentException ignored) { /* Already detached by Android. */ }
        }
    }

    private RelaxBubble(Context app) {
        super(app);
        prefs = preferences(app);
        windows = (WindowManager) app.getSystemService(Context.WINDOW_SERVICE);
        float density = getResources().getDisplayMetrics().density;
        size = Math.round(52 * density);
        gap = Math.round(8 * density);
        slop = ViewConfiguration.get(app).getScaledTouchSlop();
        frame = new WindowManager.LayoutParams(size, size,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT);
        frame.gravity = Gravity.LEFT | Gravity.TOP;
        frame.setTitle("RELAX shortcut");
        GradientDrawable disc = new GradientDrawable();
        disc.setShape(GradientDrawable.OVAL);
        disc.setColor(0xF2151515);
        disc.setStroke(Math.max(1, Math.round(1.5f * density)), Color.WHITE);
        setBackground(disc);
        setText("R");
        setTextColor(Color.WHITE);
        setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 22);
        setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        setGravity(Gravity.CENTER);
        setContentDescription("Open RELAX");
        setOnClickListener(v -> {
            Intent open = app.getPackageManager().getLaunchIntentForPackage(app.getPackageName());
            if (open == null) return;
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            try { app.startActivity(open); }
            catch (RuntimeException e) { Toast.makeText(app, "Open RELAX from Recents", Toast.LENGTH_SHORT).show(); }
        });
        restore();
    }

    private void restore() {
        DisplayMetrics bounds = new DisplayMetrics();
        windows.getDefaultDisplay().getMetrics(bounds);
        maxX = Math.max(gap, bounds.widthPixels - size - gap);
        maxY = Math.max(gap, bounds.heightPixels - size - gap * 5);
        frame.x = prefs.getBoolean("right", true) ? maxX : gap;
        frame.y = gap + Math.round(prefs.getFloat("height", .62f) * (maxY - gap));
    }

    private void update() {
        if (visible != this) return;
        try { windows.updateViewLayout(this, frame); }
        catch (RuntimeException e) { hide(); }
    }

    @Override protected void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        restore();
        update();
    }

    @Override public boolean performClick() { return super.performClick(); }

    @Override public boolean onTouchEvent(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downX = e.getRawX();
                downY = e.getRawY();
                originX = frame.x;
                originY = frame.y;
                dragged = false;
                setAlpha(.8f);
                break;
            case MotionEvent.ACTION_MOVE:
                float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
                if (!dragged && dx * dx + dy * dy <= slop * slop) break;
                dragged = true;
                frame.x = Math.min(maxX, Math.max(gap, originX + Math.round(dx)));
                frame.y = Math.min(maxY, Math.max(gap, originY + Math.round(dy)));
                update();
                break;
            case MotionEvent.ACTION_UP:
                setAlpha(1f);
                if (!dragged) return performClick();
                boolean right = frame.x >= (maxX + gap) / 2;
                frame.x = right ? maxX : gap;
                prefs.edit().putBoolean("right", right)
                    .putFloat("height", (frame.y - gap) / (float) Math.max(1, maxY - gap)).apply();
                update();
                break;
            case MotionEvent.ACTION_CANCEL:
                setAlpha(1f);
                restore();
                update();
                break;
        }
        return true;
    }
}
