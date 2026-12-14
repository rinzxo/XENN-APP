import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'dev.xenobv.xensyisme',
  appName: 'Xensyisme',
  webDir: 'android-web',
  server: {
    url: 'https://xensyismesupply.web.id/',
    cleartext: false,
    allowNavigation: ['xensyismesupply.web.id', 'www.xensyismesupply.web.id'],
  },
  android: { allowMixedContent: false, webContentsDebuggingEnabled: false, useLegacyBridge: false },
};
export default config;
