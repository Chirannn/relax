import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Radio, Search, UserPlus, Users } from 'lucide-react';
import { Badge, Button, Container, Divider, Input, Panel, Stack, Tabs } from '@relax/ui';
import { useAuthStore } from '../store/useAuthStore';
import { useSocialStore } from '../store/useSocialStore';

export function SocialPage() {
  const navigate = useNavigate();
  const { status: authStatus } = useAuthStore();
  const {
    friends,
    pendingRequests,
    searchResults,
    notifications,
    rooms,
    error,
    refreshAll,
    searchUsers,
    followUser,
    unfollowUser,
    sendFriendRequest,
    respondFriendRequest,
    markAllNotificationsRead,
    createRoom,
    joinRoom,
    leaveRoom,
  } = useSocialStore();

  const [tab, setTab] = useState('friends');
  const [query, setQuery] = useState('');
  const [roomName, setRoomName] = useState('');
  const [joinRoomId, setJoinRoomId] = useState('');

  useEffect(() => {
    if (authStatus === 'authenticated') {
      void refreshAll();
    }
  }, [authStatus, refreshAll]);

  if (authStatus !== 'authenticated') {
    return (
      <Container>
        <Panel className="max-w-lg mx-auto mt-10 space-y-4">
          <h1 className="text-xl font-semibold text-relax-text">Social & RELAX Together</h1>
          <p className="text-sm text-relax-text-secondary">
            Social features (friends, collaborative playlists, and RELAX Together listening rooms) are optional and require an account. Local music playback remains available offline in Guest Mode.
          </p>
          <Button variant="primary" size="sm" onClick={() => navigate('/auth')}>
            Sign In to Connect
          </Button>
        </Panel>
      </Container>
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <Container>
      <Stack gap="lg">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-relax-border pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
              Optional Social Connections
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-relax-text mt-1">
              Friends & RELAX Together
            </h1>
          </div>
          <Badge variant="outline">
            <Bell className="h-3 w-3 mr-1" /> {unreadCount} Unread
          </Badge>
        </header>

        {error && (
          <Panel className="text-xs text-relax-text-secondary">{error}</Panel>
        )}

        <Tabs
          activeId={tab}
          onChange={setTab}
          items={[
            {
              id: 'friends',
              label: `Friends (${friends.length})`,
              content: (
                <Panel className="space-y-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void searchUsers(query);
                    }}
                    className="flex gap-2"
                  >
                    <Input
                      aria-label="Find RELAX users"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search by display name or username..."
                    />
                    <Button type="submit" variant="primary" size="sm" leftIcon={<Search className="h-3.5 w-3.5" />}>
                      Search
                    </Button>
                  </form>

                  {searchResults.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
                        Search Results
                      </p>
                      {searchResults.map((u) => (
                        <div key={u.userId} className="flex items-center justify-between border border-relax-border p-3">
                          <div>
                            <div className="text-sm font-medium text-relax-text">{u.displayName}</div>
                            <div className="text-xs text-relax-text-muted">
                              {u.username ? `@${u.username} · ` : ''}{u.followersCount} followers
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void (u.isFollowing ? unfollowUser(u.userId) : followUser(u.userId))}
                            >
                              {u.isFollowing ? 'Unfollow' : 'Follow'}
                            </Button>
                            {!u.isFriend && (
                              <Button
                                variant="primary"
                                size="sm"
                                leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                                onClick={() => void sendFriendRequest(u.userId)}
                              >
                                Add Friend
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {pendingRequests.length > 0 && (
                    <>
                      <Divider />
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
                          Pending Friend Requests
                        </p>
                        {pendingRequests.map((req) => (
                          <div key={req.id} className="flex items-center justify-between border border-relax-border p-3">
                            <span className="text-sm text-relax-text">{req.fromDisplayName}</span>
                            <div className="flex gap-2">
                              <Button variant="primary" size="sm" onClick={() => void respondFriendRequest(req.id, 'accept')}>
                                Accept
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => void respondFriendRequest(req.id, 'decline')}>
                                Decline
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  <Divider />
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
                      Your Friends
                    </p>
                    {friends.length === 0 ? (
                      <p className="text-sm text-relax-text-secondary">No friends added yet.</p>
                    ) : (
                      friends.map((f) => (
                        <div key={f.userId} className="flex items-center justify-between border border-relax-border p-3">
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-relax-text-secondary" />
                            <span className="text-sm font-medium text-relax-text">{f.displayName}</span>
                          </div>
                          <Badge variant="outline">{f.presence}</Badge>
                        </div>
                      ))
                    )}
                  </div>
                </Panel>
              ),
            },
            {
              id: 'rooms',
              label: `RELAX Together (${rooms.length})`,
              content: (
                <Panel className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (roomName.trim()) {
                          void createRoom(roomName.trim()).then(() => setRoomName(''));
                        }
                      }}
                      className="flex gap-2"
                    >
                      <Input
                        aria-label="New listening room name"
                        value={roomName}
                        onChange={(e) => setRoomName(e.target.value)}
                        placeholder="Create listening room..."
                      />
                      <Button type="submit" variant="primary" size="sm" leftIcon={<Radio className="h-3.5 w-3.5" />}>
                        Create
                      </Button>
                    </form>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (joinRoomId.trim()) {
                          void joinRoom(joinRoomId.trim()).then(() => setJoinRoomId(''));
                        }
                      }}
                      className="flex gap-2"
                    >
                      <Input
                        aria-label="Join room ID"
                        value={joinRoomId}
                        onChange={(e) => setJoinRoomId(e.target.value)}
                        placeholder="Enter Room ID to join..."
                      />
                      <Button type="submit" variant="outline" size="sm">
                        Join
                      </Button>
                    </form>
                  </div>

                  <Divider />
                  {rooms.length === 0 ? (
                    <p className="text-sm text-relax-text-secondary">No active listening rooms.</p>
                  ) : (
                    rooms.map((r) => (
                      <div key={r.id} className="flex items-center justify-between border border-relax-border p-3">
                        <div>
                          <div className="text-sm font-medium text-relax-text">{r.name}</div>
                          <div className="text-xs text-relax-text-muted">
                            ID: {r.id} · {r.participantCount} participants · {r.isPlaying ? 'Playing' : 'Paused'}
                          </div>
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => void leaveRoom(r.id)}>
                          Leave
                        </Button>
                      </div>
                    ))
                  )}
                </Panel>
              ),
            },
            {
              id: 'notifications',
              label: `Notifications (${unreadCount})`,
              content: (
                <Panel className="space-y-3">
                  <div className="flex justify-end">
                    <Button variant="outline" size="sm" onClick={() => void markAllNotificationsRead()}>
                      Mark All Read
                    </Button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-sm text-relax-text-secondary">No notifications.</p>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="border border-relax-border p-3 flex justify-between items-center">
                        <div>
                          <div className="text-sm font-medium text-relax-text">{n.title}</div>
                          <div className="text-xs text-relax-text-secondary">{n.body}</div>
                        </div>
                        <Badge variant="outline">{n.read ? 'Read' : 'New'}</Badge>
                      </div>
                    ))
                  )}
                </Panel>
              ),
            },
          ]}
        />
      </Stack>
    </Container>
  );
}
