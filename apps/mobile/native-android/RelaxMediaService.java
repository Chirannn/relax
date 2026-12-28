package com.relax.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.ServiceCompat;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.common.util.BitmapLoader;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DataSourceBitmapLoader;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.session.DefaultMediaNotificationProvider;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@UnstableApi
public class RelaxMediaService extends MediaSessionService {
    public static final String PREFS_NAME = "relax_native_playback";
    public static final String KEY_LAST_TRACK_ID = "last_track_id";
    public static final String KEY_LAST_POSITION_MS = "last_position_ms";
    public static final String KEY_LAST_UPDATED_AT = "last_updated_at";
    private static final String TAG = "RELAX_SERVICE";
    private static final String NOTIFICATION_CHANNEL_ID = "relax_playback_channel";
    private static volatile boolean serviceRunning = false;

    private MediaSession mediaSession;
    private ExoPlayer player;
    private final ExecutorService bitmapExecutor = Executors.newSingleThreadExecutor();

    public static boolean isServiceRunning() {
        return serviceRunning;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        serviceRunning = true;

        AudioAttributes audioAttributes = new AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build();

        DefaultHttpDataSource.Factory httpFactory = new DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(true)
            .setUserAgent("RELAX-Android/1.1");
        DefaultDataSource.Factory dataSourceFactory = new DefaultDataSource.Factory(this, httpFactory);

        player = new ExoPlayer.Builder(this)
            .setMediaSourceFactory(new DefaultMediaSourceFactory(dataSourceFactory))
            .setAudioAttributes(audioAttributes, true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build();

        player.addListener(new Player.Listener() {
            @Override
            public void onIsPlayingChanged(boolean isPlaying) {
                Log.i(TAG, "onIsPlayingChanged isPlaying=" + isPlaying + " itemCount=" + player.getMediaItemCount());
                persistPlaybackSnapshot();
            }

            @Override
            public void onPlaybackStateChanged(int playbackState) {
                Log.i(TAG, "onPlaybackStateChanged state=" + playbackState);
            }

            @Override
            public void onMediaItemTransition(@Nullable MediaItem mediaItem, int reason) {
                Log.i(TAG, "onMediaItemTransition mediaId=" + (mediaItem != null ? mediaItem.mediaId : "none") + " reason=" + reason);
                persistPlaybackSnapshot();
            }

            @Override
            public void onPlayerError(androidx.media3.common.PlaybackException error) {
                Log.e(TAG, "onPlayerError code=" + error.getErrorCodeName() + " msg=" + error.getMessage());
            }
        });
        Log.i(TAG, "onCreate initialized Media3 ExoPlayer and MediaSession");

        ensureNotificationChannel();

        DefaultMediaNotificationProvider notificationProvider =
            new DefaultMediaNotificationProvider.Builder(this)
                .setChannelId(NOTIFICATION_CHANNEL_ID)
                .build();
        int smallIconId = getResources().getIdentifier(
            "ic_relax_notification",
            "drawable",
            getPackageName()
        );
        if (smallIconId != 0) {
            notificationProvider.setSmallIcon(smallIconId);
        }
        setMediaNotificationProvider(notificationProvider);

        MediaSession.Builder sessionBuilder = new MediaSession.Builder(this, player)
            .setBitmapLoader(new GrayscaleBitmapLoader(this, bitmapExecutor));

        PendingIntent sessionActivity = createSessionActivityPendingIntent();
        if (sessionActivity != null) {
            sessionBuilder.setSessionActivity(sessionActivity);
        }

        mediaSession = sessionBuilder.build();
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null && nm.getNotificationChannel(NOTIFICATION_CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                    NOTIFICATION_CHANNEL_ID,
                    "RELAX Playback",
                    NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("RELAX background audio playback controls");
                nm.createNotificationChannel(channel);
            }
        }
    }

    @Nullable
    private PendingIntent createSessionActivityPendingIntent() {
        Intent launchIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (launchIntent == null) {
            return null;
        }
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(this, 0, launchIntent, flags);
    }

    private void persistPlaybackSnapshot() {
        if (player == null) {
            return;
        }
        MediaItem current = player.getCurrentMediaItem();
        if (current == null) {
            return;
        }
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        prefs.edit()
            .putString(KEY_LAST_TRACK_ID, current.mediaId)
            .putLong(KEY_LAST_POSITION_MS, Math.max(0L, player.getCurrentPosition()))
            .putLong(KEY_LAST_UPDATED_AT, System.currentTimeMillis())
            .apply();
    }

    @Nullable
    @Override
    public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public void onTaskRemoved(@Nullable Intent rootIntent) {
        RelaxBubble.hide();
        persistPlaybackSnapshot();
        Player activePlayer = mediaSession != null ? mediaSession.getPlayer() : player;
        if (activePlayer == null || !activePlayer.getPlayWhenReady() || activePlayer.getMediaItemCount() == 0) {
            Log.i(TAG, "onTaskRemoved stopping idle service");
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            stopSelf();
        } else {
            Log.i(TAG, "onTaskRemoved preserving active playback in foreground service");
        }
    }

    @Override
    public void onDestroy() {
        serviceRunning = false;
        persistPlaybackSnapshot();
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }
        if (player != null) {
            player.release();
            player = null;
        }
        bitmapExecutor.shutdownNow();
        super.onDestroy();
    }

    private static final class GrayscaleBitmapLoader implements BitmapLoader {
        private final DataSourceBitmapLoader delegate;
        private final ExecutorService executor;

        GrayscaleBitmapLoader(Context context, ExecutorService executor) {
            this.delegate = new DataSourceBitmapLoader(context);
            this.executor = executor;
        }

        @Override
        public boolean supportsMimeType(String mimeType) {
            return delegate.supportsMimeType(mimeType);
        }

        @Override
        public ListenableFuture<Bitmap> decodeBitmap(byte[] data) {
            return Futures.transform(delegate.decodeBitmap(data), GrayscaleBitmapLoader::toGrayscale, executor);
        }

        @Override
        public ListenableFuture<Bitmap> loadBitmap(Uri uri) {
            return Futures.transform(delegate.loadBitmap(uri), GrayscaleBitmapLoader::toGrayscale, executor);
        }

        @Nullable
        private static Bitmap toGrayscale(@Nullable Bitmap source) {
            if (source == null || source.isRecycled()) {
                return source;
            }
            int width = source.getWidth();
            int height = source.getHeight();
            if (width <= 0 || height <= 0) {
                return source;
            }
            Bitmap grayscale = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(grayscale);
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            ColorMatrix matrix = new ColorMatrix();
            matrix.setSaturation(0f);
            paint.setColorFilter(new ColorMatrixColorFilter(matrix));
            canvas.drawBitmap(source, 0f, 0f, paint);
            return grayscale;
        }
    }
}
