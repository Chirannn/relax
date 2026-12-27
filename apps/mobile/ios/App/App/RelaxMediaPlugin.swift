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

    private var remoteCommandsRegistered = false

    public override func load() {
        registerRemoteCommands()
    }

    private func registerRemoteCommands() {
        if remoteCommandsRegistered { return }
        remoteCommandsRegistered = true
        let commandCenter = MPRemoteCommandCenter.shared()

        commandCenter.playCommand.isEnabled = true
        commandCenter.playCommand.addTarget { [weak self] _ in
            self?.notifyListeners("remoteCommand", data: ["action": "play"])
            return .success
        }

        commandCenter.pauseCommand.isEnabled = true
        commandCenter.pauseCommand.addTarget { [weak self] _ in
            self?.notifyListeners("remoteCommand", data: ["action": "pause"])
            return .success
        }

        commandCenter.nextTrackCommand.isEnabled = true
        commandCenter.nextTrackCommand.addTarget { [weak self] _ in
            self?.notifyListeners("remoteCommand", data: ["action": "next"])
            return .success
        }

        commandCenter.previousTrackCommand.isEnabled = true
        commandCenter.previousTrackCommand.addTarget { [weak self] _ in
            self?.notifyListeners("remoteCommand", data: ["action": "previous"])
            return .success
        }

        commandCenter.changePlaybackPositionCommand.isEnabled = true
        commandCenter.changePlaybackPositionCommand.addTarget { [weak self] event in
            if let posEvent = event as? MPChangePlaybackPositionCommandEvent {
                self?.notifyListeners("remoteCommand", data: [
                    "action": "seek",
                    "positionSeconds": posEvent.positionTime
                ])
                return .success
            }
            return .commandFailed
        }
    }

    @objc func configureAudioSession(_ call: CAPPluginCall) {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setActive(true)
            registerRemoteCommands()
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
