import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.relax.app',
  appName: 'RELAX',
  webDir: '../web/dist',
  backgroundColor: '#000000',
  server: {
    androidScheme: 'https',
    allowNavigation: ['127.0.0.1', 'localhost'],
  },
  android: {
    backgroundColor: '#000000',
  },
  ios: {
    backgroundColor: '#000000',
    contentInset: 'automatic',
  },
};

export default config;
