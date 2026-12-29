import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.oltinimperiyasi.tycoon',
  appName: 'Oltin Imperiyasi',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#060b16',
      overlaysWebView: false,
    },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#060b16',
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#060b16',
  },
};

export default config;
