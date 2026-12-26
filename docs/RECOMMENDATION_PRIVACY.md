# RELAX — Recommendation Privacy

- `UserPrivacySettingsModel.record_listening_history` and `UserTasteProfile.personalizationEnabled` are enforced before recording behavioral events.
- Disabling personalization immediately clears personalized Home feeds without affecting local playback.
- Guest users retain taste profiles locally in `localStorage`; private local audio is never uploaded.
