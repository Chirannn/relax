import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Divider, Input, Modal, Toggle } from '@relax/ui';
import { useAuthStore } from '../../store/useAuthStore';

export function AccountSettingsSection() {
  const navigate = useNavigate();
  const {
    status,
    user,
    sessions,
    devices,
    busy,
    error,
    logout,
    updateProfile,
    changePassword,
    loadSessions,
    revokeSessions,
    loadDevices,
    removeDevice,
    exportUserData,
    deleteAccount,
  } = useAuthStore();

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'authenticated' && user) {
      setDisplayName(user.displayName);
      setUsername(user.username ?? '');
      setBio(user.bio ?? '');
      void loadSessions();
      void loadDevices();
    }
  }, [status, user, loadSessions, loadDevices]);

  if (status !== 'authenticated' || !user) {
    return (
      <>
        <Divider />
        <div className="space-y-3 text-sm">
          <p className="text-relax-text-secondary">
            You are currently using RELAX in Guest Mode. Local music playback and device-local library work offline without an account.
          </p>
          <Button variant="primary" size="sm" onClick={() => navigate('/auth')}>
            Sign In
          </Button>
        </div>
      </>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    await updateProfile({
      displayName,
      username: username.trim() || null,
      bio: bio.trim() || null,
    });
    setProfileMsg('Profile saved.');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMsg('Password updated and other sessions revoked.');
    } catch (err) {
      setPasswordMsg(err instanceof Error ? err.message : 'Password update failed');
    }
  };

  const handleExport = async () => {
    const data = await exportUserData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relax-account-export-${user.userId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteConfirm = async () => {
    setDeleteError(null);
    try {
      await deleteAccount(deletePassword, true);
      setDeleteModalOpen(false);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Account deletion failed');
    }
  };

  return (
    <>
      <Divider />
      <div className="space-y-6 text-sm">
        {error && (
          <div className="border border-relax-border bg-relax-elevated px-3 py-2 text-xs text-relax-text">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-medium text-relax-text">{user.email}</div>
            <div className="text-xs text-relax-text-muted">User ID: {user.userId}</div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">{user.isVerified ? 'Verified' : 'Unverified'}</Badge>
            <Button variant="ghost" size="sm" onClick={() => void logout()} disabled={busy}>
              Sign Out
            </Button>
          </div>
        </div>

        <Divider />

        <form onSubmit={handleSaveProfile} className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">Profile</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              aria-label="Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display Name"
              required
            />
            <Input
              aria-label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username (optional)"
            />
          </div>
          <Input
            aria-label="Bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Short bio (optional)"
          />
          <div className="flex items-center gap-3">
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              Save Profile
            </Button>
            {profileMsg && <span className="text-xs text-relax-text-secondary">{profileMsg}</span>}
          </div>
        </form>

        <Divider />

        <form onSubmit={handleChangePassword} className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
            Change Password
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              type="password"
              aria-label="Current Password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              required
            />
            <Input
              type="password"
              aria-label="New Password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              minLength={8}
              required
            />
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" variant="outline" size="sm" disabled={busy}>
              Update Password
            </Button>
            {passwordMsg && <span className="text-xs text-relax-text-secondary">{passwordMsg}</span>}
          </div>
        </form>

        <Divider />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
              Active Sessions ({sessions.length})
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void revokeSessions({ revokeAll: true })}
              disabled={busy}
            >
              Sign Out All Devices
            </Button>
          </div>
          {(Array.isArray(sessions) ? sessions : []).map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-2 border border-relax-border px-3 py-2"
            >
              <div>
                <div className="text-xs font-medium text-relax-text">
                  {s.deviceName} ({s.platform}) {s.isCurrent ? '— Current' : ''}
                </div>
                <div className="text-[11px] text-relax-text-muted">
                  Last active: {new Date(s.lastActiveAt).toLocaleString()}
                </div>
              </div>
              {!s.isCurrent && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void revokeSessions({ sessionId: s.id })}
                >
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </div>

        <Divider />

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
            Registered Devices ({devices.length})
          </p>
          {devices.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between gap-2 border border-relax-border px-3 py-2"
            >
              <div>
                <div className="text-xs font-medium text-relax-text">
                  {d.name} ({d.platform})
                </div>
                <div className="text-[11px] text-relax-text-muted">
                  Version {d.appVersion}
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => void removeDevice(d.id)}>
                Remove
              </Button>
            </div>
          ))}
        </div>

        <Divider />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" onClick={() => void handleExport()}>
            Export My Data (JSON)
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDeleteModalOpen(true)}>
            Delete Account
          </Button>
        </div>
      </div>

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Delete RELAX Account"
      >
        <div className="space-y-4">
          <p className="text-sm text-relax-text-secondary">
            This permanently deletes your account, sessions, profile, and server-stored playlists. Local music files on your device are untouched.
          </p>
          <Input
            type="password"
            aria-label="Confirm password for deletion"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Enter your password to confirm"
          />
          {deleteError && <p className="text-xs text-relax-text">{deleteError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!deletePassword || busy}
              onClick={() => void handleDeleteConfirm()}
            >
              Permanently Delete
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

export function PrivacySettingsSection() {
  const { status, privacy, loadPrivacy, updatePrivacy } = useAuthStore();

  useEffect(() => {
    if (status === 'authenticated' && !privacy) {
      void loadPrivacy();
    }
  }, [status, privacy, loadPrivacy]);

  if (status !== 'authenticated') {
    return (
      <>
        <Divider />
        <p className="text-sm text-relax-text-secondary">
          Sign in to manage server-synced profile visibility and history privacy preferences. Local playback never leaves your device.
        </p>
      </>
    );
  }

  if (!privacy) {
    return (
      <>
        <Divider />
        <p className="text-sm text-relax-text-secondary">Loading privacy settings...</p>
      </>
    );
  }

  return (
    <>
      <Divider />
      <div className="space-y-4 text-sm">
        <Toggle
          checked={privacy.profileVisibility === 'public'}
          onChange={(isPub) =>
            void updatePrivacy({ ...privacy, profileVisibility: isPub ? 'public' : 'private' })
          }
          label="Public profile visibility"
        />
        <Toggle
          checked={privacy.playlistDefaultVisibility === 'public'}
          onChange={(isPub) =>
            void updatePrivacy({ ...privacy, playlistDefaultVisibility: isPub ? 'public' : 'private' })
          }
          label="Default new playlists to public"
        />
        <Toggle
          checked={privacy.recordListeningHistory}
          onChange={(val) => void updatePrivacy({ ...privacy, recordListeningHistory: val })}
          label="Record server listening history"
        />
        <Toggle
          checked={privacy.recordSearchHistory}
          onChange={(val) => void updatePrivacy({ ...privacy, recordSearchHistory: val })}
          label="Record server search history"
        />
      </div>
    </>
  );
}
