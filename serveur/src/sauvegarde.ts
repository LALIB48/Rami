// La sauvegarde des parties, confiée aux joueurs.
//
// Un hébergeur gratuit éteint le serveur quand personne ne joue, et sa mémoire est perdue.
// À chaque coup, on envoie donc aux joueurs une copie de la partie, que leur navigateur garde.
// Au réveil, le premier qui revient la rend au serveur. Elle est chiffrée et authentifiée avec une
// clé que seul le serveur connaît : un joueur ne peut ni y lire les mains des autres, ni la modifier.

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

/** À augmenter si la forme des parties change : les anciennes sauvegardes seront alors ignorées. */
const FORMAT = 1;
const IV = 12;
const TAG = 16;

export class Coffre {
  #cle: Buffer;

  /** Sans secret, la clé est tirée au sort : les sauvegardes ne survivent pas à un redémarrage. */
  constructor(secret?: string) {
    this.#cle = secret ? createHash('sha256').update(secret).digest() : randomBytes(32);
  }

  fermer(contenu: unknown): string {
    const iv = randomBytes(IV);
    const chiffre = createCipheriv('aes-256-gcm', this.#cle, iv);
    const texte = deflateRawSync(JSON.stringify({ format: FORMAT, contenu }));
    return Buffer.concat([iv, chiffre.update(texte), chiffre.final(), chiffre.getAuthTag()]).toString('base64');
  }

  /** Rend le contenu, ou null si la sauvegarde est abîmée, falsifiée ou d'un autre format. */
  ouvrir(sauvegarde: string): unknown {
    try {
      const b = Buffer.from(sauvegarde, 'base64');
      const chiffre = createDecipheriv('aes-256-gcm', this.#cle, b.subarray(0, IV), { authTagLength: TAG });
      chiffre.setAuthTag(b.subarray(-TAG));
      const texte = Buffer.concat([chiffre.update(b.subarray(IV, -TAG)), chiffre.final()]);
      const { format, contenu } = JSON.parse(inflateRawSync(texte).toString());
      return format === FORMAT ? contenu : null;
    } catch {
      return null;
    }
  }
}
