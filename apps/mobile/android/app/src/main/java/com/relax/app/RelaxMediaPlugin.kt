package com.relax.app

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "RelaxMedia")
class RelaxMediaPlugin : Plugin(), AudioManager.OnAudioFocusChangeListener {
    private var audioManager: AudioManager? = null
    private var focusRequest: AudioFocusRequest? = null

    override fun load() {
        audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    }

    @PluginMethod
    fun requestAudioFocus(call: PluginCall) {
        val manager = audioManager
        if (manager == null) {
            call.reject("AudioManager unavailable")
            return
        }
        val granted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                )
                .setOnAudioFocusChangeListener(this)
                .build()
            focusRequest = req
            manager.requestAudioFocus(req) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        } else {
            @Suppress("DEPRECATION")
            manager.requestAudioFocus(
                this,
                AudioManager.STREAM_MUSIC,
                AudioManager.AUDIOFOCUS_GAIN
            ) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        }

        val result = JSObject()
        result.put("granted", granted)
        call.resolve(result)
    }

    override fun onAudioFocusChange(focusChange: Int) {
        val state = when (focusChange) {
            AudioManager.AUDIOFOCUS_GAIN -> "gained"
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> "lost_transient"
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> "lost_transient_can_duck"
            else -> "lost_permanent"
        }
        val payload = JSObject()
        payload.put("state", state)
        notifyListeners("audioFocusChanged", payload)
    }
}
