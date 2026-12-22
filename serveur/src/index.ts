import { creerServeur } from './serveur.ts';

const port = Number(process.env.PORT) || 3000;
creerServeur().http.listen(port, () => console.log(`Rami prêt : http://localhost:${port}`));
