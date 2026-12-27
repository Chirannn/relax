package com.relax.app;

import android.Manifest;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

@CapacitorPlugin(name = "RelaxAudio")
public class RelaxAudioPlugin extends Plugin {
    private static final String TAG = "RELAX_AUDIO";
    private static final int REQ_POST_NOTIFICATIONS = 4109;
    private ListenableFuture<MediaController> controllerFuture;
    private MediaController controller;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        connectController();
    }

    private void startMediaServiceForeground() {
        try {
            Intent intent = new Intent(getContext(), RelaxMediaService.class);
            ContextCompat.startForegroundService(getContext(), intent);
        } catch (Exception e) {
            Log.w(TAG, "startForegroundService failed: " + e.getMessage());
        }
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
        controllerFuture = new MediaController.Builder(getContext(), sessionToken).buildAsync();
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

    private void ensureNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getActivity() != null) {
            if (
                ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                ActivityCompat.requestPermissions(
                    getActivity(),
                    new String[] { Manifest.permission.POST_NOTIFICATIONS },
                    REQ_POST_NOTIFICATIONS
                );
            }
        }
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        ensureNotificationPermissionIfNeeded();
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
            || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        JSObject res = new JSObject();
        res.put("granted", granted);
        call.resolve(res);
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

        ensureNotificationPermissionIfNeeded();
        startMediaServiceForeground();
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
        ensureNotificationPermissionIfNeeded();
        startMediaServiceForeground();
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
        if (controllerFuture != null) {
            MediaController.releaseFuture(controllerFuture);
            controllerFuture = null;
        }
        controller = null;
        super.handleOnDestroy();
    }
}
