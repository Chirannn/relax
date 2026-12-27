import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Disc3, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { Button, Divider, IconButton, Input, Modal, Panel } from '@relax/ui';
import { useAuthStore } from '../../store/useAuthStore';
import { useStartupStore } from '../../store/useStartupStore';
import { isNativeGoogleAuthSupported, signInWithNativeGoogle } from '../../services/nativeGoogleAuth';

export function AuthGateScreen() {
  const {
    googleConfigured,
    googleClientId,
    googleConfigLoading,
    busy,
    error,
    checkGoogleConfig,
    login,
    loginWithGoogle,
    clearError,
  } = useAuthStore();
  const navigate = useNavigate();
  const { enterAsGuest, onAuthSuccess } = useStartupStore();

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [policyModal, setPolicyModal] = useState<'privacy' | 'terms' | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void checkGoogleConfig();
  }, [checkGoogleConfig]);

  const nativeGoogle = isNativeGoogleAuthSupported();

  useEffect(() => {
    if (nativeGoogle || !googleConfigured || !googleClientId || !googleBtnRef.current) return;
    const renderGoogleBtn = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (res) => {
          if (res.credential) {
            void loginWithGoogle(res.credential, true, true)
              .then(() => {
                navigate('/', { replace: true });
                return onAuthSuccess();
              })
              .catch(() => {
                // error state is surfaced by useAuthStore
              });
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        width: 320,
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogleBtn();
      return;
    }
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = renderGoogleBtn;
      document.head.appendChild(script);
    }
  }, [nativeGoogle, googleConfigured, googleClientId, loginWithGoogle, onAuthSuccess, navigate]);

  const handleNativeGoogleSignIn = async () => {
    if (!googleClientId) return;
    setLocalError(null);
    clearError();
    try {
      const idToken = await signInWithNativeGoogle(googleClientId);
      await loginWithGoogle(idToken, true, true);
      navigate('/', { replace: true });
      await onAuthSuccess();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google Sign-In failed');
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();
    try {
      await login({ email, password, rememberMe: true });
      await onAuthSuccess();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign in failed');
    }
  };

  const displayError = localError || error;

  return (
    <div className="relax-scattered-shell min-h-screen w-full bg-[#000000] text-white flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-[0_0_32px_rgba(255,255,255,0.18)]">
            <Disc3 className="h-8 w-8" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-[0.22em]">RELAX</h1>
            <p className="text-sm text-relax-text-secondary">
              Music. Without distractions.
            </p>
          </div>
        </div>

        <Panel elevated className="rounded-2xl border-white/[0.12] space-y-4">
          {displayError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white"
            >
              <span>{displayError}</span>
              <Button variant="ghost" size="sm" onClick={() => { setLocalError(null); clearError(); }}>
                Retry
              </Button>
            </div>
          )}

          <div className="space-y-2.5">
            {googleConfigLoading ? (
              <Button type="button" variant="outline" className="w-full rounded-full" disabled>
                Checking Google Sign-In...
              </Button>
            ) : googleConfigured && nativeGoogle ? (
              <Button
                type="button"
                variant="outline"
                className="w-full rounded-full"
                disabled={busy}
                onClick={() => void handleNativeGoogleSignIn()}
              >
                Continue with Google
              </Button>
            ) : googleConfigured ? (
              <div className="flex justify-center">
                <div ref={googleBtnRef} className="overflow-hidden rounded-full" />
              </div>
            ) : (
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 rounded-full"
                  disabled
                >
                  Continue with Google (Unavailable)
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => void checkGoogleConfig()}
                >
                  Retry
                </Button>
              </div>
            )}

            <Button
              type="button"
              variant="primary"
              className="w-full rounded-full"
              disabled={busy}
              onClick={() => void enterAsGuest()}
            >
              Continue as Guest
            </Button>
            <p className="text-[11px] text-center text-relax-text-muted">
              Guest preferences and playlists are stored locally on this device.
            </p>
          </div>

          <Divider />

          {!showEmailForm ? (
            <button
              type="button"
              onClick={() => setShowEmailForm(true)}
              className="w-full text-center text-xs text-relax-text-secondary hover:text-white transition-colors"
            >
              Sign in with Email
            </button>
          ) : (
            <form onSubmit={handleEmailLogin} className="space-y-3">
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                aria-label="Email address"
              />
              <div className="flex items-center gap-2">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  aria-label="Password"
                />
                <IconButton
                  type="button"
                  size="sm"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  icon={showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                />
              </div>
              <Button type="submit" variant="secondary" className="w-full rounded-full" disabled={busy}>
                {busy ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>
          )}
        </Panel>

        <div className="flex items-center justify-center gap-4 text-[11px] text-relax-text-muted">
          <button type="button" onClick={() => setPolicyModal('privacy')} className="hover:text-white">
            Privacy Policy
          </button>
          <span>·</span>
          <button type="button" onClick={() => setPolicyModal('terms')} className="hover:text-white">
            Terms of Service
          </button>
        </div>
      </div>

      <Modal
        open={policyModal !== null}
        onClose={() => setPolicyModal(null)}
        title={policyModal === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
        className="rounded-2xl border-white/[0.12] bg-[#0e0e0e]"
      >
        <div className="space-y-3 text-xs text-relax-text-secondary leading-relaxed">
          <div className="flex items-center gap-2 text-white font-medium">
            <ShieldCheck className="h-4 w-4" />
            <span>{policyModal === 'privacy' ? 'Data Isolation & Privacy' : 'Authorized Playback'}</span>
          </div>
          {policyModal === 'privacy' ? (
            <p>
              RELAX stores only the identity and music preferences you explicitly choose. Guest data stays on your device. You can export or delete your account data anytime in Settings.
            </p>
          ) : (
            <p>
              RELAX uses official authorized streaming players and your local audio library without bypassing platform playback rules.
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
