import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Badge, Button, Checkbox, Container, Divider, IconButton, Input, Panel } from '@relax/ui';
import { streamingApiClient } from '../store/useStreamingStore';
import { useAuthStore } from '../store/useAuthStore';

type AuthMode = 'login' | 'register' | 'forgot';

export function AuthPage() {
  const navigate = useNavigate();
  const { status, user, busy, error, login, register, logout, clearError } = useAuthStore();

  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setInfoMessage(null);
    clearError();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);
    try {
      await login({ email, password, rememberMe });
      navigate('/settings');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign in failed');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);
    if (password !== passwordConfirm) {
      setLocalError('Passwords do not match.');
      return;
    }
    if (!acceptTerms) {
      setLocalError('Please accept the Terms and Privacy Policy.');
      return;
    }
    try {
      const res = await register({
        displayName,
        email,
        password,
        passwordConfirm,
        acceptTerms,
      });
      if (!res.emailDeliveryConfigured) {
        setInfoMessage('Account created. Email delivery is not configured on this server.');
      }
      navigate('/settings');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);
    try {
      const res = await streamingApiClient.forgotPassword(email);
      setInfoMessage(
        res.emailDeliveryConfigured
          ? res.message
          : `${res.message} (Email delivery is not configured on this instance.)`,
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Password recovery request failed');
    }
  };

  if (status === 'authenticated' && user) {
    return (
      <Container>
        <div className="max-w-lg mx-auto py-8 space-y-6">
          <Panel className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-semibold text-relax-text">{user.displayName}</h1>
                <p className="text-sm text-relax-text-secondary">{user.email}</p>
              </div>
              <Badge variant="outline">{user.isVerified ? 'Verified' : 'Unverified'}</Badge>
            </div>
            <Divider />
            <div className="flex flex-wrap gap-3">
              <Button variant="primary" size="sm" onClick={() => navigate('/settings')}>
                Manage Account & Security
              </Button>
              <Button variant="secondary" size="sm" onClick={() => navigate('/library/local')}>
                Go to Library
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void logout()} disabled={busy}>
                Sign Out
              </Button>
            </div>
          </Panel>
        </div>
      </Container>
    );
  }

  const displayError = localError || error;

  return (
    <Container>
      <div className="max-w-md mx-auto py-8 space-y-6">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-relax-text">RELAX Account</h1>
          <p className="text-sm text-relax-text-secondary">
            Music. Without distractions.
          </p>
        </div>

        <Panel className="space-y-5">
          <div className="flex border-b border-relax-border pb-3 gap-2">
            <Button
              variant={mode === 'login' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => switchMode('login')}
            >
              Sign In
            </Button>
            <Button
              variant={mode === 'register' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => switchMode('register')}
            >
              Create Account
            </Button>
            <Button
              variant={mode === 'forgot' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => switchMode('forgot')}
            >
              Recover
            </Button>
          </div>

          {displayError && (
            <div
              role="alert"
              className="rounded-md border border-relax-border bg-relax-elevated px-3 py-2 text-xs text-relax-text"
            >
              {displayError}
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="rounded-md border border-relax-border bg-relax-elevated px-3 py-2 text-xs text-relax-text-secondary"
            >
              {infoMessage}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="text-xs font-medium text-relax-text-secondary">
                  Email address
                </label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="text-xs font-medium text-relax-text-secondary">
                  Password
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                  />
                  <IconButton
                    type="button"
                    size="sm"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    icon={showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <Checkbox
                  label="Remember me"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-xs text-relax-text-secondary hover:text-relax-text underline"
                >
                  Forgot password?
                </button>
              </div>

              <Button type="submit" variant="primary" className="w-full" disabled={busy}>
                {busy ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-name" className="text-xs font-medium text-relax-text-secondary">
                  Display name
                </label>
                <Input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="text-xs font-medium text-relax-text-secondary">
                  Email address
                </label>
                <Input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="text-xs font-medium text-relax-text-secondary">
                  Password (minimum 8 characters)
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                  />
                  <IconButton
                    type="button"
                    size="sm"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    icon={showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-confirm" className="text-xs font-medium text-relax-text-secondary">
                  Confirm password
                </label>
                <Input
                  id="reg-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={passwordConfirm}
                  onChange={(e) => setPasswordConfirm(e.target.value)}
                  placeholder="Repeat your password"
                />
              </div>

              <Checkbox
                label="I accept the Terms of Service and Privacy Policy"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
              />

              <Button type="submit" variant="primary" className="w-full" disabled={busy}>
                {busy ? 'Creating account...' : 'Create Account'}
              </Button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <p className="text-xs text-relax-text-secondary">
                Enter your email address. If an account exists and email delivery is configured, recovery instructions will be sent.
              </p>
              <div className="space-y-1.5">
                <label htmlFor="forgot-email" className="text-xs font-medium text-relax-text-secondary">
                  Email address
                </label>
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <Button type="submit" variant="primary" className="w-full">
                Request Password Reset
              </Button>
            </form>
          )}

          <Divider />
          <div className="text-center space-y-2">
            <p className="text-xs text-relax-text-muted">
              Local music playback and device-local library remain available without an account.
            </p>
            <Button variant="ghost" size="sm" onClick={() => navigate('/library/local')}>
              Continue as Guest (Local Music)
            </Button>
          </div>
        </Panel>
      </div>
    </Container>
  );
}
