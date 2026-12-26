import type { AudioFocusState, AudioRouteInfo } from '@relax/shared-types';

export interface FocusPolicyDecision {
  shouldPause: boolean;
  shouldDuck: boolean;
  shouldResumeOnRegain: boolean;
  duckMultiplier: number;
}

export class AudioFocusManager {
  private currentState: AudioFocusState = 'gained';
  private pausedByFocusLoss = false;

  getState(): AudioFocusState {
    return this.currentState;
  }

  handleFocusChange(
    nextState: AudioFocusState,
    isCurrentlyPlaying: boolean,
  ): FocusPolicyDecision {
    this.currentState = nextState;

    if (nextState === 'lost_permanent') {
      this.pausedByFocusLoss = false;
      return {
        shouldPause: isCurrentlyPlaying,
        shouldDuck: false,
        shouldResumeOnRegain: false,
        duckMultiplier: 1,
      };
    }

    if (nextState === 'lost_transient') {
      this.pausedByFocusLoss = isCurrentlyPlaying;
      return {
        shouldPause: isCurrentlyPlaying,
        shouldDuck: false,
        shouldResumeOnRegain: false,
        duckMultiplier: 1,
      };
    }

    if (nextState === 'lost_transient_can_duck') {
      return {
        shouldPause: false,
        shouldDuck: isCurrentlyPlaying,
        shouldResumeOnRegain: false,
        duckMultiplier: 0.25,
      };
    }

    // Regained
    const shouldResume = this.pausedByFocusLoss;
    this.pausedByFocusLoss = false;
    return {
      shouldPause: false,
      shouldDuck: false,
      shouldResumeOnRegain: shouldResume,
      duckMultiplier: 1,
    };
  }
}

export class AudioRouteManager {
  private routes: AudioRouteInfo[] = [
    {
      id: 'default',
      label: 'System Default Output',
      kind: 'default',
      isDefault: true,
      isActive: true,
    },
  ];
  private pauseOnHeadphoneDisconnect = true;

  setPauseOnHeadphoneDisconnect(enabled: boolean): void {
    this.pauseOnHeadphoneDisconnect = enabled;
  }

  getPauseOnHeadphoneDisconnect(): boolean {
    return this.pauseOnHeadphoneDisconnect;
  }

  getRoutes(): AudioRouteInfo[] {
    return [...this.routes];
  }

  updateRoutes(nextRoutes: AudioRouteInfo[]): {
    activeRoute: AudioRouteInfo;
    shouldPausePlayback: boolean;
  } {
    const prevActive = this.routes.find((r) => r.isActive);
    this.routes =
      nextRoutes.length > 0
        ? nextRoutes
        : [
            {
              id: 'default',
              label: 'System Default Output',
              kind: 'default',
              isDefault: true,
              isActive: true,
            },
          ];

    const nextActive =
      this.routes.find((r) => r.isActive) ??
      this.routes.find((r) => r.isDefault) ??
      this.routes[0];

    const wasHeadphones =
      prevActive?.kind === 'wired_headphones' ||
      prevActive?.kind === 'bluetooth_headphones';
    const isNowSpeakerOrDefault =
      nextActive.kind === 'built_in_speaker' || nextActive.kind === 'default';

    return {
      activeRoute: nextActive,
      shouldPausePlayback:
        this.pauseOnHeadphoneDisconnect && wasHeadphones && isNowSpeakerOrDefault,
    };
  }
}
