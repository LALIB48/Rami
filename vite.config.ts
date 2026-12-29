import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

const dossier = (nom: string) => fileURLToPath(new URL(nom, import.meta.url));

// Le client historique reste servi directement par Node. Vite ne sert qu'au client compilé.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, dossier('./'), 'RAMI_');
  const brut = env.RAMI_SERVER_URL || (mode === 'mobile'
    ? 'https://rami-tallage.onrender.com'
    : 'http://localhost:3000');
  const url = new URL(brut);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('RAMI_SERVER_URL doit être une origine HTTP(S), sans chemin ni identifiants.');
  }
  if (mode === 'mobile' && url.protocol !== 'https:') {
    throw new Error('La compilation mobile exige une adresse HTTPS.');
  }

  return {
    root: dossier('./client/'),
    base: './',
    envDir: dossier('./'),
    resolve: { alias: { '/client/src': dossier('./client/src') } },
    define: { __RAMI_SERVEUR__: JSON.stringify(url.origin) },
    build: { outDir: dossier('./dist/'), emptyOutDir: true },
  };
});
