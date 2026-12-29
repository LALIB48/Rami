import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ramitallage.app',
  appName: 'Rami Tallage',
  webDir: 'dist',
  // Les ressources sont embarquées dans l'application, jamais téléchargées comme une page distante.
  server: { androidScheme: 'https' },
};

export default config;
