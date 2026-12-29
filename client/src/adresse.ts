// Sur le navigateur historique, le serveur reste celui qui sert la page.
// Le client compilé (Vite / Capacitor) reçoit une origine explicite à la compilation.
declare const __RAMI_SERVEUR__: string;

export function origineServeur(page: Pick<Location, 'protocol' | 'host'>, configuree?: string): string {
  return configuree ? new URL(configuree).origin : `${page.protocol}//${page.host}`;
}

export function adresseSocket(origine: string): string {
  const url = new URL(origine);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
}

export function adresseInvitation(origine: string, code: string): string {
  const url = new URL('/', origine);
  url.searchParams.set('salon', code);
  return url.href;
}

export function serveurCourant(): string {
  return origineServeur(location, typeof __RAMI_SERVEUR__ === 'undefined' ? undefined : __RAMI_SERVEUR__);
}
