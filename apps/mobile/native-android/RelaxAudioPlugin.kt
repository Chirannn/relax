package com.relax.app

import android.content.ComponentName
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors

@CapacitorPlugin(name = "RelaxAudio")
class RelaxAudioPlugin : Plugin() {
    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun load() {
        val sessionToken = SessionToken(
            context,
            ComponentName(context, RelaxMediaService::class.java),
        )
        controllerFuture = MediaController.Builder(context, sessionToken).buildAsync()
        controllerFuture?.addListener({
            controller = controllerFuture?.get()
            controller?.addListener(object : Player.Listener {
                override fun onIsPlayingChanged(isPlaying: Boolean) {
                    val data = JSObject().apply {
                        put("isPlaying", isPlaying)
                    }
                    notifyListeners("playbackState", data)
                }

                override fun onPlaybackStateChanged(playbackState: Int) {
                    if (playbackState == Player.STATE_ENDED) {
                        notifyListeners("trackEnded", JSObject())
                    }
                }
            })
        }, MoreExecutors.directExecutor())
    }

    @PluginMethod
    fun play(call: PluginCall) {
        val url = call.getString("url") ?: return call.reject("Missing url")
        val title = call.getString("title") ?: "RELAX"
        val artist = call.getString("artist") ?: ""
        val album = call.getString("album") ?: ""
        val artworkUrl = call.getString("artworkUrl")
        val positionMs = call.getLong("positionMs") ?: 0L

        mainHandler.post {
            val ctrl = controller
            if (ctrl == null) {
                call.reject("MediaController not ready")
                return@post
            }
            val metadataBuilder = MediaMetadata.Builder()
                .setTitle(title)
                .setArtist(artist)
                .setAlbumTitle(album)
            if (!artworkUrl.isNullOrBlank()) {
                metadataBuilder.setArtworkUri(Uri.parse(artworkUrl))
            }
            val item = MediaItem.Builder()
                .setUri(url)
                .setMediaMetadata(metadataBuilder.build())
                .build()
            ctrl.setMediaItem(item, positionMs)
            ctrl.prepare()
            ctrl.play()
            call.resolve()
        }
    }

    @PluginMethod
    fun pause(call: PluginCall) {
        mainHandler.post {
            controller?.pause()
            call.resolve()
        }
    }

    @PluginMethod
    fun resume(call: PluginCall) {
        mainHandler.post {
            controller?.play()
            call.resolve()
        }
    }

    @PluginMethod
    fun seekTo(call: PluginCall) {
        val positionMs = call.getLong("positionMs") ?: 0L
        mainHandler.post {
            controller?.seekTo(positionMs)
            call.resolve()
        }
    }

    @PluginMethod
    fun setVolume(call: PluginCall) {
        val volume = (call.getDouble("volume") ?: 1.0).toFloat().coerceIn(0f, 1f)
        mainHandler.post {
            controller?.volume = volume
            call.resolve()
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        mainHandler.post {
            controller?.stop()
            call.resolve()
        }
    }

    @PluginMethod
    fun getPosition(call: PluginCall) {
        mainHandler.post {
            val ctrl = controller
            val res = JSObject().apply {
                put("positionMs", ctrl?.currentPosition ?: 0L)
                put("durationMs", ctrl?.duration ?: 0L)
                put("isPlaying", ctrl?.isPlaying ?: false)
            }
            call.resolve(res)
        }
    }

    override fun handleOnDestroy() {
        controllerFuture?.let { MediaController.releaseFuture(it) }
        controllerFuture = null
        controller = null
        super.handleOnDestroy()
    }
}
