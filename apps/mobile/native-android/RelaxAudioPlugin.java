package com.relax.app;

import android.content.ComponentName;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;

@CapacitorPlugin(name = "RelaxAudio")
public class RelaxAudioPlugin extends Plugin {
    private ListenableFuture<MediaController> controllerFuture;
    private MediaController controller;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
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
                        JSObject data = new JSObject();
                        data.put("isPlaying", isPlaying);
                        notifyListeners("playbackState", data);
                    }

                    @Override
                    public void onPlaybackStateChanged(int playbackState) {
                        if (playbackState == Player.STATE_ENDED) {
                            notifyListeners("trackEnded", new JSObject());
                        }
                    }
                });
            } catch (Exception ignored) {
                // Controller initialization failure handled when methods check controller == null
            }
        }, ContextCompat.getMainExecutor(getContext()));
    }

    @PluginMethod
    public void play(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing url");
            return;
        }
        String title = call.getString("title", "RELAX");
        String artist = call.getString("artist", "");
        String album = call.getString("album", "");
        String artworkUrl = call.getString("artworkUrl");
        Long positionMsObj = call.getLong("positionMs", 0L);
        long positionMs = positionMsObj != null ? positionMsObj : 0L;

        mainHandler.post(() -> {
            if (controller == null) {
                call.reject("MediaController not ready");
                return;
            }
            MediaMetadata.Builder metadataBuilder = new MediaMetadata.Builder()
                .setTitle(title)
                .setArtist(artist)
                .setAlbumTitle(album);
            if (artworkUrl != null && !artworkUrl.isEmpty()) {
                metadataBuilder.setArtworkUri(Uri.parse(artworkUrl));
            }
            MediaItem item = new MediaItem.Builder()
                .setUri(url)
                .setMediaMetadata(metadataBuilder.build())
                .build();
            controller.setMediaItem(item, positionMs);
            controller.prepare();
            controller.play();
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
    public void stop(PluginCall call) {
        mainHandler.post(() -> {
            if (controller != null) {
                controller.stop();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void getPosition(PluginCall call) {
        mainHandler.post(() -> {
            JSObject res = new JSObject();
            res.put("positionMs", controller != null ? controller.getCurrentPosition() : 0L);
            res.put("durationMs", controller != null ? controller.getDuration() : 0L);
            res.put("isPlaying", controller != null && controller.isPlaying());
            call.resolve(res);
        });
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
