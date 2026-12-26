# Troubleshooting Guide

- **Backend shows Offline**: Local music and Guest Mode still work. Start the FastAPI server (`uvicorn app.main:app`) for account/streaming/sync features.
- **Audio does not play**: Check browser autoplay policy (click Play), audio output device in **Settings → Audio**, or verify local file permissions.
- **RELAX Connect unavailable**: Sign in to an account and register the device on `/connect`.
- **Downloads disabled for a provider**: The provider does not expose authorized offline download rights in `@relax/provider-sdk`.
