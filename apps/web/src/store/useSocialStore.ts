import { create } from 'zustand';
import type {
  FriendRequestItem,
  ListeningRoomSummary,
  SocialNotification,
  SocialProfileSummary,
} from '@relax/shared-types';
import { streamingApiClient } from './useStreamingStore';

interface SocialState {
  friends: SocialProfileSummary[];
  pendingRequests: FriendRequestItem[];
  searchResults: SocialProfileSummary[];
  notifications: SocialNotification[];
  rooms: ListeningRoomSummary[];
  loading: boolean;
  error: string | null;

  refreshAll: () => Promise<void>;
  searchUsers: (query: string) => Promise<void>;
  followUser: (userId: string) => Promise<void>;
  unfollowUser: (userId: string) => Promise<void>;
  sendFriendRequest: (userId: string) => Promise<void>;
  respondFriendRequest: (requestId: string, action: 'accept' | 'decline') => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  createRoom: (name: string) => Promise<ListeningRoomSummary>;
  joinRoom: (roomId: string) => Promise<void>;
  leaveRoom: (roomId: string) => Promise<void>;
}

export const useSocialStore = create<SocialState>((set, get) => ({
  friends: [],
  pendingRequests: [],
  searchResults: [],
  notifications: [],
  rooms: [],
  loading: false,
  error: null,

  refreshAll: async () => {
    set({ loading: true, error: null });
    try {
      const [friends, pendingRequests, notifications, rooms] = await Promise.all([
        streamingApiClient.listFriends() as Promise<SocialProfileSummary[]>,
        streamingApiClient.listPendingFriendRequests() as Promise<FriendRequestItem[]>,
        streamingApiClient.listSocialNotifications(),
        streamingApiClient.listListeningRooms(),
      ]);
      set({ friends, pendingRequests, notifications, rooms, loading: false });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Social features require sign-in and connectivity.',
      });
    }
  },

  searchUsers: async (query) => {
    if (!query.trim()) {
      set({ searchResults: [] });
      return;
    }
    const results = (await streamingApiClient.searchSocialUsers(query.trim())) as SocialProfileSummary[];
    set({ searchResults: results });
  },

  followUser: async (userId) => {
    await streamingApiClient.followUser(userId);
    set((s) => ({
      searchResults: s.searchResults.map((u) =>
        u.userId === userId ? { ...u, isFollowing: true, followersCount: u.followersCount + 1 } : u
      ),
    }));
  },

  unfollowUser: async (userId) => {
    await streamingApiClient.unfollowUser(userId);
    set((s) => ({
      searchResults: s.searchResults.map((u) =>
        u.userId === userId ? { ...u, isFollowing: false, followersCount: Math.max(0, u.followersCount - 1) } : u
      ),
    }));
  },

  sendFriendRequest: async (userId) => {
    await streamingApiClient.sendFriendRequest(userId);
  },

  respondFriendRequest: async (requestId, action) => {
    await streamingApiClient.respondFriendRequest(requestId, action);
    await get().refreshAll();
  },

  markAllNotificationsRead: async () => {
    await streamingApiClient.markAllSocialNotificationsRead();
    set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) }));
  },

  createRoom: async (name) => {
    const room = await streamingApiClient.createListeningRoom(name);
    await get().refreshAll();
    return room as ListeningRoomSummary;
  },

  joinRoom: async (roomId) => {
    await streamingApiClient.joinListeningRoom(roomId);
    await get().refreshAll();
  },

  leaveRoom: async (roomId) => {
    await streamingApiClient.leaveListeningRoom(roomId);
    await get().refreshAll();
  },
}));
