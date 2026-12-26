import Foundation
import AVFoundation
import MediaPlayer
import Capacitor

@objc(RelaxMediaPlugin)
public class RelaxMediaPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RelaxMediaPlugin"
    public let jsName = "RelaxMedia"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configureAudioSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateNowPlaying", returnType: CAPPluginReturnPromise)
    ]

    @objc func configureAudioSession(_ call: CAPPluginCall) {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setActive(true)
            call.resolve(["configured": true])
        } catch {
            call.reject("Failed to configure AVAudioSession: \(error.localizedDescription)")
        }
    }

    @objc func updateNowPlaying(_ call: CAPPluginCall) {
        let title = call.getString("title") ?? "RELAX"
        let artist = call.getString("artist") ?? ""
        let duration = call.getDouble("durationSeconds") ?? 0
        let elapsed = call.getDouble("positionSeconds") ?? 0
        let rate = call.getBool("isPlaying") == true ? 1.0 : 0.0

        DispatchQueue.main.async {
            MPNowPlayingInfoCenter.default().nowPlayingInfo = [
                MPMediaItemPropertyTitle: title,
                MPMediaItemPropertyArtist: artist,
                MPMediaItemPropertyPlaybackDuration: duration,
                MPNowPlayingInfoPropertyElapsedPlaybackTime: elapsed,
                MPNowPlayingInfoPropertyPlaybackRate: rate
            ]
            call.resolve(["updated": true])
        }
    }
}
