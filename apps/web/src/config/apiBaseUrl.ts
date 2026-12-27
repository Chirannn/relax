const PRODUCTION_API_BASE_URL = 'https://relax-ten-orcin.vercel.app/api/v1';

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
  };
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (configured) return configured;
  if (
    typeof window !== 'undefined' &&
    (window as CapacitorWindow).Capacitor?.isNativePlatform?.() &&
    window.location.hostname === 'localhost'
  ) {
    return PRODUCTION_API_BASE_URL;
  }
  return '/api/v1';
}
