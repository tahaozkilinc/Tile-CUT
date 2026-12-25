import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fayansustasi.app',
  appName: 'Fayans Ustasi',
  webDir: 'dist',
  backgroundColor: '#1f3f7a',
  ios: { contentInset: 'never' },
  android: { allowMixedContent: false },
  plugins: {
    SystemBars: {
      // Light status and navigation bar icons over the dark cobalt game.
      style: 'DARK',
      // index.html uses viewport-fit=cover; saying so up front stops a layout jump at start-up.
      initialViewportFitValueHint: 'cover',
    },
    LocalNotifications: {
      // Android: the energy reminder uses the white tile icon tinted in the game's cobalt.
      smallIcon: 'ic_stat_tile',
      iconColor: '#2b5fb8',
    },
  },
};

export default config;
