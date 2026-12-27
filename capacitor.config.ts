import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.wizardcard.app',
  appName: 'WizardCard',
  webDir: 'dist',
  server: {
    // Serve bundled dist/ from https://localhost inside Android WebView
    // so WebCrypto (ECDH + AES-GCM), Clipboard API, and Supabase WSS all work natively.
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#eef5fd',
    allowMixedContent: false,
  },
};

export default config;
