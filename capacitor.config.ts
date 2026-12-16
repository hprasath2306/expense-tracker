import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.hprasath.spendwise',
  appName: 'SpendHush',
  webDir: 'dist',
  loggingBehavior: 'none',
  android: { allowMixedContent: false },
};

export default config;
