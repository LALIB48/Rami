import { creerServeur } from './serveur.ts';

const port = Number(process.env.PORT) || 3000;
const secret = process.env.CLE_SAUVEGARDE;
creerServeur(secret).http.listen(port, () => {
  console.log(`Rami prêt : http://localhost:${port}`);
  console.log(secret ? 'Les parties survivent à un redémarrage.' : 'Pas de CLE_SAUVEGARDE : les parties seront perdues au redémarrage.');
});
