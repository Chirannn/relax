import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.relax.app',
  appName: 'RELAX',
  webDir: '../web/dist',
  backgroundColor: '#000000',
  server: {
    url: 'https://relax-ten-orcin.vercel.app',
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: [
      '127.0.0.1',
      'localhost',
      'relax-ten-orcin.vercel.app',
      '*.vercel.app',
      '*.youtube.com',
      '*.googlevideo.com',
      'accounts.google.com',
      '*.googleusercontent.com',
    ],
  },
  android: {
    backgroundColor: '#000000',
    allowMixedContent: true,
  },
  ios: {
    backgroundColor: '#000000',
    contentInset: 'automatic',
  },
  plugins: {
    SplashScreen: {
      backgroundColor: '#000000',
      launchShowDuration: 0,
    },
  },
};

export default config;
