package com.relax.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "RelaxAudio",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class RelaxAudioPlugin extends Plugin {
    private static final String TAG = "RELAX_AUDIO";
    private static final String NOTIFICATION_CHANNEL_ID = "relax_playback_channel";
    private ListenableFuture<MediaController> controllerFuture;
    private MediaController controller;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        connectController();
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        RelaxBubble.hide();
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        if (getActivity() != null) RelaxBubble.show(getActivity());
    }

    @PluginMethod
    public void setFloatingShortcut(PluginCall call) {
        onSettingsThread(call, () -> {
            android.app.Activity owner = getActivity();
            if (owner == null || owner.isFinishing() || owner.isDestroyed()
                    || Build.VERSION.SDK_INT < 26 || !owner.hasWindowFocus()) {
                call.reject("Open RELAX to change the floating shortcut.");
                return;
            }
            boolean enable = Boolean.TRUE.equals(call.getBoolean("enabled", false));
            if (!enable) RelaxBubble.hide();
            if (enable && !RelaxBubble.allowed(owner)) {
                try {
                    Intent settings = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + owner.getPackageName()));
                    if (settings.resolveActivity(owner.getPackageManager()) == null) settings.setData(null);
                    owner.startActivity(settings);
                } catch (RuntimeException ex) {
                    call.reject("Open Display over other apps in Android Settings and choose RELAX.");
                    return;
                }
            }
            RelaxBubble.preferences(owner).edit().putBoolean("enabled", enable).apply();
            call.resolve();
        });
    }

    // Finish persisting existing WebView cookies before an OS process restart.
    // No tokens are copied into preferences or logs.
    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        android.os.AsyncTask.THREAD_POOL_EXECUTOR.execute(() -> {
            try {
                android.webkit.CookieManager.getInstance().flush();
            } catch (RuntimeException e) {
                Log.w(TAG, "Could not flush WebView cookies");
            }
        });
    }

    private void onSettingsThread(PluginCall call, Runnable action) {
        mainHandler.post(() -> {
            android.app.Activity owner = getActivity();
            if (owner == null || owner.isFinishing() || owner.isDestroyed()) {
                call.reject("RELAX activity unavailable");
                return;
            }
            try {
                action.run();
            } catch (RuntimeException e) {
                Log.w(TAG, "Could not complete playback settings action", e);
                call.reject("Unable to access Android playback settings");
            }
        });
    }

    private void withControllerReady(Runnable action, PluginCall call) {
        mainHandler.post(() -> {
            if (controller != null) {
                action.run();
                return;
            }
            if (controllerFuture == null) {
                connectController();
            }
            if (controllerFuture == null) {
                call.reject("MediaController unavailable");
                return;
            }
            controllerFuture.addListener(() -> {
                if (controller != null) {
                    action.run();
                } else {
                    Log.e(TAG, "MediaController failed to connect");
                    call.reject("MediaController not ready");
                }
            }, ContextCompat.getMainExecutor(getContext()));
        });
    }

    private void connectController() {
        SessionToken sessionToken = new SessionToken(
            getContext(),
            new ComponentName(getContext(), RelaxMediaService.class)
        );
        controllerFuture = new MediaController.Builder(getContext(), sessionToken).setApplicationLooper(Looper.getMainLooper()).buildAsync();
        controllerFuture.addListener(() -> {
            try {
                controller = controllerFuture.get();
                controller.addListener(new Player.Listener() {
                    @Override
                    public void onIsPlayingChanged(boolean isPlaying) {
                        emitPlaybackState();
                    }

                    @Override
                    public void onPlaybackStateChanged(int playbackState) {
                        emitPlaybackState();
                        if (playbackState == Player.STATE_ENDED) {
                            notifyListeners("trackEnded", new JSObject());
                        }
                    }

                    @Override
                    public void onMediaItemTransition(@Nullable MediaItem mediaItem, int reason) {
                        JSObject data = new JSObject();
                        data.put("trackId", mediaItem != null ? mediaItem.mediaId : "");
                        data.put("currentIndex", controller != null ? controller.getCurrentMediaItemIndex() : 0);
                        data.put("durationMs", controller != null ? Math.max(0L, controller.getDuration()) : 0L);
                        notifyListeners("trackChanged", data);
                        emitPlaybackState();
                    }

                    @Override
                    public void onPositionDiscontinuity(
                        Player.PositionInfo oldPosition,
                        Player.PositionInfo newPosition,
                        int reason
                    ) {
                        emitPlaybackState();
                    }
                    @Override
                    public void onPlayerError(androidx.media3.common.PlaybackException error) {
                        Log.e(TAG, "onPlayerError code=" + error.getErrorCodeName() + " msg=" + error.getMessage());
                        JSObject data = new JSObject();
                        data.put("message", error.getMessage() != null ? error.getMessage() : "Native playback error");
                        notifyListeners("playbackError", data);
                    }
                });
                Log.i(TAG, "MediaController connected to RelaxMediaService");
                emitPlaybackState();
            } catch (Exception e) {
                Log.e(TAG, "connectController failed: " + e.getMessage());
            }
        }, ContextCompat.getMainExecutor(getContext()));
    }

    private void emitPlaybackState() {
        if (controller == null) {
            return;
        }
        MediaItem current = controller.getCurrentMediaItem();
        JSObject data = new JSObject();
        data.put("isPlaying", controller.isPlaying());
        data.put("isBuffering", controller.getPlaybackState() == Player.STATE_BUFFERING);
        data.put("positionMs", Math.max(0L, controller.getCurrentPosition()));
        data.put("durationMs", Math.max(0L, controller.getDuration()));
        data.put("trackId", current != null ? current.mediaId : "");
        data.put("currentIndex", controller.getCurrentMediaItemIndex());
        notifyListeners("playbackState", data);
    }

    private MediaItem buildMediaItem(
        String id,
        String url,
        String title,
        String artist,
        String album,
        @Nullable String artworkUrl
    ) {
        MediaMetadata.Builder metadataBuilder = new MediaMetadata.Builder()
            .setTitle(title != null && !title.isEmpty() ? title : "RELAX")
            .setDisplayTitle(title != null && !title.isEmpty() ? title : "RELAX")
            .setSubtitle(artist != null && !artist.isEmpty() ? artist : "RELAX")
            .setArtist(artist != null ? artist : "")
            .setAlbumTitle(album != null ? album : "");
        if (artworkUrl != null && !artworkUrl.isEmpty()) {
            metadataBuilder.setArtworkUri(Uri.parse(artworkUrl));
        }
        MediaItem.Builder itemBuilder = new MediaItem.Builder()
            .setUri(Uri.parse(url))
            .setMediaMetadata(metadataBuilder.build());
        if (id != null && !id.isEmpty()) {
            itemBuilder.setMediaId(id);
        }
        return itemBuilder.build();
    }

    private boolean isChannelEnabled(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        }
        NotificationChannel channel = nm.getNotificationChannel(NOTIFICATION_CHANNEL_ID);
        if (channel == null) {
            return NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        }
        return channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    private int getChannelImportance(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return -1;
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return -1;
        }
        NotificationChannel channel = nm.getNotificationChannel(NOTIFICATION_CHANNEL_ID);
        return channel != null ? channel.getImportance() : -1;
    }

    private boolean isIgnoringBatteryOptimizationsInternal(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return true;
        }
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
    }

    private boolean launchIntentSafely(Intent intent) {
        try {
            android.app.Activity owner = getActivity();
            if (owner == null || owner.isFinishing() || owner.isDestroyed() || !owner.hasWindowFocus()) return false;
            owner.startActivity(intent);
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Failed to open settings intent", e);
            return false;
        }
    }

    private boolean openAppDetailsSettingsIntent() {
        Context ctx = getContext();
        Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        fallback.setData(Uri.fromParts("package", ctx.getPackageName(), null));
        return launchIntentSafely(fallback);
    }

    private boolean openNotificationSettingsIntent(boolean channelOnly) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (channelOnly && getChannelImportance(ctx) != -1) {
                Intent channelIntent = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
                channelIntent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
                channelIntent.putExtra(Settings.EXTRA_CHANNEL_ID, NOTIFICATION_CHANNEL_ID);
                if (launchIntentSafely(channelIntent)) {
                    return true;
                }
            }
            Intent appNotifIntent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            appNotifIntent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
            if (launchIntentSafely(appNotifIntent)) {
                return true;
            }
        }
        return openAppDetailsSettingsIntent();
    }

    private JSObject buildCapabilitiesObject() {
        Context ctx = getContext();
        String manufacturer = Build.MANUFACTURER != null ? Build.MANUFACTURER : "";
        String brand = Build.BRAND != null ? Build.BRAND : "";
        boolean isVivo = manufacturer.toLowerCase().contains("vivo")
            || brand.toLowerCase().contains("vivo")
            || brand.toLowerCase().contains("iqoo");
        boolean notificationsEnabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        boolean channelEnabled = isChannelEnabled(ctx);
        JSObject res = new JSObject();
        res.put("sdkInt", Build.VERSION.SDK_INT);
        res.put("manufacturer", manufacturer);
        res.put("brand", brand);
        res.put("model", Build.MODEL != null ? Build.MODEL : "");
        res.put("isVivo", isVivo);
        res.put("notificationsEnabled", notificationsEnabled);
        res.put("channelEnabled", channelEnabled);
        res.put("channelImportance", getChannelImportance(ctx));
        res.put("ignoringBatteryOptimizations", isIgnoringBatteryOptimizationsInternal(ctx));
        if (Build.VERSION.SDK_INT >= 26) {
            res.put("bubbleEnabled", RelaxBubble.preferences(ctx).getBoolean("enabled", false));
            res.put("bubbleAllowed", RelaxBubble.allowed(ctx));
        }
        res.put("serviceRunning", RelaxMediaService.isServiceRunning());
        res.put("controllerReady", controller != null);

        boolean activeNotificationVisible = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                try {
                    for (android.service.notification.StatusBarNotification entry : nm.getActiveNotifications()) {
                        android.app.Notification n = entry.getNotification();
                        if (Build.VERSION.SDK_INT >= 26
                                ? NOTIFICATION_CHANNEL_ID.equals(n.getChannelId())
                                : n.extras.containsKey(android.app.Notification.EXTRA_MEDIA_SESSION)) {
                            activeNotificationVisible = true;
                            break;
                        }
                    }
                } catch (Exception ignored) {
                }
            }
        }
        int playbackState = controller != null ? controller.getPlaybackState() : 0;
        boolean isPlaying = controller != null && controller.isPlaying();
        int mediaItemCount = controller != null ? controller.getMediaItemCount() : 0;
        long currentPositionMs = controller != null ? Math.max(0L, controller.getCurrentPosition()) : 0L;
        MediaItem currentItem = controller != null ? controller.getCurrentMediaItem() : null;
        String currentTrackId = currentItem != null && currentItem.mediaId != null ? currentItem.mediaId : "";
        String currentTitle = (currentItem != null && currentItem.mediaMetadata != null && currentItem.mediaMetadata.title != null)
            ? currentItem.mediaMetadata.title.toString()
            : "";
        boolean foregroundServiceActive = RelaxMediaService.isServiceRunning()
            && ((mediaItemCount > 0 && (isPlaying || playbackState == Player.STATE_BUFFERING || playbackState == Player.STATE_READY))
                || activeNotificationVisible);

        res.put("playbackState", playbackState);
        res.put("isPlaying", isPlaying);
        res.put("mediaItemCount", mediaItemCount);
        res.put("currentPositionMs", currentPositionMs);
        res.put("currentTrackId", currentTrackId);
        res.put("currentTitle", currentTitle);
        res.put("activeNotificationVisible", activeNotificationVisible);
        res.put("foregroundServiceActive", foregroundServiceActive);
        return res;
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        onSettingsThread(call, () -> {
            Context ctx = getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (
                    ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED
                ) {
                    JSObject res = buildCapabilitiesObject();
                    res.put("granted", true);
                    res.put("status", "granted");
                    call.resolve(res);
                    return;
                }
                requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
                return;
            }

            boolean notificationsEnabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled();
            boolean channelEnabled = isChannelEnabled(ctx);
            boolean granted = notificationsEnabled && channelEnabled;
            boolean openSettingsIfDisabled = call.getBoolean("openSettingsIfDisabled", true);
            boolean openedSettings = false;
            if (!granted && openSettingsIfDisabled) {
                openedSettings = openNotificationSettingsIntent(!channelEnabled && notificationsEnabled);
            }
            JSObject res = buildCapabilitiesObject();
            res.put("granted", granted);
            res.put("status", granted ? "granted" : "denied");
            res.put("openedSettings", openedSettings);
            call.resolve(res);
        });
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        if (call == null) return;
        onSettingsThread(call, () -> {
            Context ctx = getContext();
            boolean runtimeGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                || getPermissionState("notifications") == PermissionState.GRANTED
                || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
            boolean notificationsEnabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled();
            boolean channelEnabled = isChannelEnabled(ctx);
            boolean granted = runtimeGranted && notificationsEnabled && channelEnabled;

            String status;
            if (granted) {
                status = "granted";
            } else if (
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getActivity() != null
                && !ActivityCompat.shouldShowRequestPermissionRationale(getActivity(), Manifest.permission.POST_NOTIFICATIONS)
            ) {
                status = "permanently_denied";
            } else {
                status = "denied";
            }

            JSObject res = buildCapabilitiesObject();
            res.put("granted", granted);
            res.put("status", status);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void getBackgroundCapabilities(PluginCall call) {
        onSettingsThread(call, () -> call.resolve(buildCapabilitiesObject()));
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        onSettingsThread(call, () -> {
            boolean channelOnly = call.getBoolean("channelOnly", false);
            boolean opened = openNotificationSettingsIntent(channelOnly);
            JSObject res = new JSObject();
            res.put("opened", opened);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        onSettingsThread(call, () -> {
            boolean opened = false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                opened = launchIntentSafely(intent);
            }
            if (!opened) {
                opened = openAppDetailsSettingsIntent();
            }
            JSObject res = new JSObject();
            res.put("opened", opened);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        onSettingsThread(call, () -> {
            boolean opened = openAppDetailsSettingsIntent();
            JSObject res = new JSObject();
            res.put("opened", opened);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void testBackgroundPlayback(PluginCall call) {
        // Diagnostics must never start an idle foreground service.
        onSettingsThread(call, () -> {
            JSObject res = buildCapabilitiesObject();
            res.put("ok", controller != null && controller.isPlaying());
            call.resolve(res);
        });
    }

    @PluginMethod
    public void play(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing url");
            return;
        }
        String trackId = call.getString("trackId", "");
        String title = call.getString("title", "RELAX");
        String artist = call.getString("artist", "");
        String album = call.getString("album", "");
        String artworkUrl = call.getString("artworkUrl");
        Long positionMsObj = call.getLong("positionMs", 0L);
        long positionMs = positionMsObj != null ? positionMsObj : 0L;

        Log.i(TAG, "play requested trackId=" + trackId);

        withControllerReady(() -> {
            MediaItem item = buildMediaItem(trackId, url, title, artist, album, artworkUrl);
            controller.setMediaItem(item, positionMs);
            controller.prepare();
            controller.play();
            call.resolve();
        }, call);
    }

    @PluginMethod
    public void playQueue(PluginCall call) {
        JSArray tracksArray = call.getArray("tracks");
        if (tracksArray == null || tracksArray.length() == 0) {
            call.reject("Missing tracks");
            return;
        }
        int startIndex = Math.max(0, call.getInt("startIndex", 0));
        Long positionMsObj = call.getLong("positionMs", 0L);
        long positionMs = positionMsObj != null ? positionMsObj : 0L;

        List<MediaItem> mediaItems = new ArrayList<>();
        for (int i = 0; i < tracksArray.length(); i++) {
            JSONObject obj = tracksArray.optJSONObject(i);
            if (obj == null) {
                continue;
            }
            String url = obj.optString("url", "");
            if (url.isEmpty()) {
                continue;
            }
            mediaItems.add(
                buildMediaItem(
                    obj.optString("id", ""),
                    url,
                    obj.optString("title", "RELAX"),
                    obj.optString("artist", ""),
                    obj.optString("album", ""),
                    obj.optString("artworkUrl", "")
                )
            );
        }

        if (mediaItems.isEmpty()) {
            call.reject("No playable tracks in queue");
            return;
        }

        int boundedIndex = Math.min(startIndex, mediaItems.size() - 1);
        Log.i(TAG, "playQueue requested count=" + mediaItems.size() + " startIndex=" + boundedIndex);

        withControllerReady(() -> {
            controller.setMediaItems(mediaItems, boundedIndex, positionMs);
            controller.prepare();
            controller.play();
            call.resolve();
        }, call);
    }

    @PluginMethod
    public void appendQueue(PluginCall call) {
        JSArray tracksArray = call.getArray("tracks");
        if (tracksArray == null || tracksArray.length() == 0) {
            call.resolve();
            return;
        }
        List<MediaItem> mediaItems = new ArrayList<>();
        for (int i = 0; i < tracksArray.length(); i++) {
            JSONObject obj = tracksArray.optJSONObject(i);
            if (obj == null) {
                continue;
            }
            String url = obj.optString("url", "");
            if (url.isEmpty()) {
                continue;
            }
            mediaItems.add(
                buildMediaItem(
                    obj.optString("id", ""),
                    url,
                    obj.optString("title", "RELAX"),
                    obj.optString("artist", ""),
                    obj.optString("album", ""),
                    obj.optString("artworkUrl", "")
                )
            );
        }
        if (mediaItems.isEmpty()) {
            call.resolve();
            return;
        }
        mainHandler.post(() -> {
            if (controller != null) {
                controller.addMediaItems(mediaItems);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        mainHandler.post(() -> {
            if (controller != null) {
                controller.pause();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void resume(PluginCall call) {
        mainHandler.post(() -> {
            if (controller != null) {
                controller.play();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void next(PluginCall call) {
        mainHandler.post(() -> {
            if (controller != null && controller.hasNextMediaItem()) {
                controller.seekToNextMediaItem();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void previous(PluginCall call) {
        mainHandler.post(() -> {
            if (controller != null) {
                if (controller.getCurrentPosition() > 3000 || !controller.hasPreviousMediaItem()) {
                    controller.seekTo(0L);
                } else {
                    controller.seekToPreviousMediaItem();
                }
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void seekTo(PluginCall call) {
        Long positionMsObj = call.getLong("positionMs", 0L);
        long positionMs = positionMsObj != null ? positionMsObj : 0L;
        mainHandler.post(() -> {
            if (controller != null) {
                controller.seekTo(positionMs);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void setVolume(PluginCall call) {
        Double volObj = call.getDouble("volume", 1.0);
        float volume = (float) Math.max(0.0, Math.min(1.0, volObj != null ? volObj : 1.0));
        mainHandler.post(() -> {
            if (controller != null) {
                controller.setVolume(volume);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void setRepeatMode(PluginCall call) {
        String mode = call.getString("mode", "off");
        int repeatMode = Player.REPEAT_MODE_OFF;
        if ("one".equals(mode)) {
            repeatMode = Player.REPEAT_MODE_ONE;
        } else if ("all".equals(mode)) {
            repeatMode = Player.REPEAT_MODE_ALL;
        }
        final int finalMode = repeatMode;
        mainHandler.post(() -> {
            if (controller != null) {
                controller.setRepeatMode(finalMode);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void setShuffleMode(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        mainHandler.post(() -> {
            if (controller != null) {
                controller.setShuffleModeEnabled(enabled);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        mainHandler.post(() -> {
            if (controller != null) {
                controller.stop();
                controller.clearMediaItems();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void getPosition(PluginCall call) {
        mainHandler.post(() -> {
            JSObject res = new JSObject();
            res.put("positionMs", controller != null ? Math.max(0L, controller.getCurrentPosition()) : 0L);
            res.put("durationMs", controller != null ? Math.max(0L, controller.getDuration()) : 0L);
            res.put("isPlaying", controller != null && controller.isPlaying());
            call.resolve(res);
        });
    }

    @PluginMethod
    public void getSessionState(PluginCall call) {
        mainHandler.post(() -> {
            JSObject res = new JSObject();
            MediaItem current = controller != null ? controller.getCurrentMediaItem() : null;
            boolean hasActiveSession = controller != null && current != null;
            res.put("hasActiveSession", hasActiveSession);
            res.put("isPlaying", controller != null && controller.isPlaying());
            res.put("isBuffering", controller != null && controller.getPlaybackState() == Player.STATE_BUFFERING);
            res.put("trackId", current != null ? current.mediaId : "");
            res.put("currentIndex", controller != null ? controller.getCurrentMediaItemIndex() : 0);
            res.put("positionMs", controller != null ? Math.max(0L, controller.getCurrentPosition()) : 0L);
            res.put("durationMs", controller != null ? Math.max(0L, controller.getDuration()) : 0L);

            SharedPreferences prefs = getContext().getSharedPreferences(
                RelaxMediaService.PREFS_NAME,
                Context.MODE_PRIVATE
            );
            res.put("lastSavedTrackId", prefs.getString(RelaxMediaService.KEY_LAST_TRACK_ID, ""));
            res.put("lastSavedPositionMs", prefs.getLong(RelaxMediaService.KEY_LAST_POSITION_MS, 0L));
            call.resolve(res);
        });
    }

    @PluginMethod
    public void cacheAudioData(PluginCall call) {
        String fileName = call.getString("fileName", "track.mp3");
        String base64Data = call.getString("base64Data");
        if (base64Data == null || base64Data.isEmpty()) {
            call.reject("Missing base64Data");
            return;
        }
        try {
            String safeName = fileName.replaceAll("[^a-zA-Z0-9._-]", "_");
            File cacheDir = new File(getContext().getCacheDir(), "relax_audio");
            if (!cacheDir.exists()) {
                cacheDir.mkdirs();
            }
            File outFile = new File(cacheDir, safeName);
            byte[] decoded = Base64.decode(base64Data, Base64.DEFAULT);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(decoded);
            }
            JSObject res = new JSObject();
            res.put("uri", Uri.fromFile(outFile).toString());
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Failed to cache audio file: " + e.getMessage());
        }
    }

    @Override
    protected void handleOnDestroy() {
        RelaxBubble.hide();
        if (controllerFuture != null) {
            MediaController.releaseFuture(controllerFuture);
            controllerFuture = null;
        }
        controller = null;
        super.handleOnDestroy();
    }
}
