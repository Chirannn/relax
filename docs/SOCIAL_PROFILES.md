# RELAX — Social Profiles & User Discovery

`/api/v1/social/users/search` searches `UserProfileModel` by display name or username while enforcing `SocialPrivacyModel.discoverable` and `UserBlockModel` exclusions. Email addresses, password hashes, and private history are never exposed.
