# RELAX — Follow & Friend Relationships

- **Following**: Unidirectional (`UserFollowModel`), separate from artist following.
- **Friendships**: Mutual (`FriendRequestModel` with `pending | accepted | declined` state transitions). Blocked users cannot follow or send friend requests.
