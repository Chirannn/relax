# Native Platform Architecture

Phase 18 introduces `@relax/platform-core` as the shared platform abstraction layer across Web, Tauri 2 Desktop, and Capacitor Mobile.

## Modules (`packages/platform-core`)
- `PlatformDetectionService`: Detects OS (`windows`, `linux`, `macos`, `android`, `ios`, `web`), runtime (`tauri`, `capacitor`, `browser`), and form factor.
- `PlatformCapabilityManager`: Reports honest per-platform capability levels (`supported`, `partial`, `platform_dependent`, `permission_dependent`, `unsupported`).
- `AudioFocusManager` & `AudioRouteManager`: Handles transient/permanent focus loss, ducking, and pause-on-headphone-disconnect policies.
- `ApplicationLifecycleManager` & `CrashRecoveryManager`: Tracks foreground/background/suspended states, power modes (`battery_saver`, `balanced`, `performance`), and incremental recovery checkpoints.
- `DeepLinkValidator`: Enforces `relax://` and `https://` route allowlists and rejects URLs containing credentials or tokens.
- `PermissionManager` & `SecureStorageManager`: Enforces least-privilege permissions (blocking contacts/camera/microphone/precise_location) and safe key validation.
- `PlatformEventBus`: Typed platform event stream integrated into `usePlatformStore`.
