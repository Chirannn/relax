interface RelaxGoogleAuthPluginInterface {
  signIn(opts: { serverClientId: string }): Promise<{
    idToken: string;
    email?: string;
    displayName?: string;
  }>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      RelaxGoogleAuth?: RelaxGoogleAuthPluginInterface;
    };
  };
}

export function isNativeGoogleAuthSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  return Boolean(
    cap?.isNativePlatform?.() &&
      cap?.getPlatform?.() === 'android' &&
      cap?.Plugins?.RelaxGoogleAuth,
  );
}

export async function signInWithNativeGoogle(serverClientId: string): Promise<string> {
  const plugin = (window as CapacitorWindow).Capacitor?.Plugins?.RelaxGoogleAuth;
  if (!plugin) {
    throw new Error('Native Google Sign-In is unavailable on this build.');
  }
  const res = await plugin.signIn({ serverClientId });
  if (!res?.idToken) {
    throw new Error('Google Sign-In did not return an ID token.');
  }
  return res.idToken;
}
