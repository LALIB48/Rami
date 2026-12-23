// Ce que disent les bots. Pour en ajouter : une ligne dans la bonne liste, rien d'autre à changer.
// {nom} est celui qui vient d'agir, {total} les points de son tallage.

export type Moment =
  | 'jeTalle' | 'ilTalle' | 'jeFinis' | 'ilFinit' | 'finDouble' | 'jeSuisElimine' | 'jeGagne'
  | 'onMeRamasse' | 'jokerPris' | 'jokerJete' | 'mancheNulle'
  | 'mauvaiseMain' | 'dams' | 'damsRefuse' | 'damsAccepte' | 'veto'
  | 'lent' | 'arrivee' | 'onMeParle' | 'damsJeVeuxBien' | 'damsNon';

export const REPLIQUES: Record<Moment, readonly string[]> = {
  jeTalle: ['Et boum', 'Allez, {total}', 'Je pose ça là', 'Respirez, c’est que {total}', 'Bon, on commence à jouer ?', '{total}. Qui dit mieux ?', 'Ça, c’est fait'],
  ilTalle: ['Déjà ?!', 'Le chanceux', '{total}… tranquille {nom}', 'Ok {nom} est en forme', 'Mais comment', 'J’allais taller, évidemment', 'Bon, faut que je me réveille', 'Il a tout pris lui'],
  jeFinis: ['Trop facile', 'Fallait être meilleur', 'Merci, au revoir', 'gg ez', 'C’est tout pour moi', 'Quelqu’un d’autre veut essayer ?', 'Je préviens, je suis chaud', 'Même pas transpiré', 'On me dit souvent que j’abuse'],
  ilFinit: ['Fais chier', 'J’étais à UNE carte', 'Nan mais sérieux', 'Bien joué {nom}… non en vrai ça me saoule', 'La prochaine est pour moi', 'Chatte de fou', 'J’avais une main de malade en plus', 'Je demande la VAR', 'Ok, revanche', 'Pfff'],
  finDouble: ['Avec un joker en plus… sérieusement ?', 'Le double, le manque de respect', '200 dans la vue, super', 'C’est méchant ça {nom}'],
  jeSuisElimine: ['Bon bah je retourne sur TFT', 'Le jeu est truqué', 'Je joue plus avec vous', 'J’ai lagué'],
  jeGagne: ['Je suis le meilleur, c’est mathématique', 'Champion. Vous pouvez applaudir', 'Et c’est qui le patron ?'],
  onMeRamasse: ['Rends-la !', 'Ah mince, pas celle-là', 'Cadeau, de rien', 'Je le savais, j’aurais dû la garder', 'Voleur', 'Bon, je jette plus rien'],
  jokerPris: ['Hop, à moi le joker', 'Mon joker !!', 'Pas touche au joker', 'Le vol de joker, classique'],
  jokerJete: ['Il a jeté un joker ??', 'T’as cliqué à côté {nom} ?', 'On est d’accord que c’était un joker ?'],
  mancheNulle: ['Tout ça pour ça', 'Personne ? Vraiment ?'],
  mauvaiseMain: ['C’est quoi cette main', 'Qui a mélangé ?', 'J’ai rien. Mais rien.', 'Bon, on va souffrir', 'Même en priant ça passe pas'],
  dams: ['Dams', 'DAMS', 'Dams dams dams', 'Allez dams', 'Dams svp', 'Qui est chaud pour un dams ?', 'Franchement dams', 'dams ?'],
  damsRefuse: ['Lâcheur va', 'T’as trop une bonne main {nom} toi', 'Ok {nom}, je m’en souviendrai', 'Radin', 'Ça sent la bonne main chez {nom}'],
  damsAccepte: ['Merciii', 'Ouf', 'Enfin des gens bien', 'On oublie cette manche, elle a jamais existé'],
  veto: ['Le veto, forcément', 'Trois doubles, la poisse', 'Ah ouais, le veto direct'],
  lent: ['C’est pour aujourd’hui {nom} ?', '{nom} est parti faire une game de LoL ou quoi ?', 'Allô {nom} ?', 'Prends ton temps {nom}, surtout', 'Je vais me faire un thé', '{nom} réfléchit… ou il dort'],
  arrivee: ['Encore un qui va perdre', 'Bienvenue {nom}, t’as amené des gâteaux ?', 'Salut {nom}, installe-toi'],
  onMeParle: ['Quoi ?', 'Parle à ma main', 'Je joue, là', 'Moi au moins je calcule mes points', 'Concentre-toi sur tes cartes {nom}', 'C’est du harcèlement'],
  damsJeVeuxBien: ['Grave, dams', 'Je suis pour', 'Ah oui oui dams'],
  damsNon: ['Dams ? Jamais de la vie', 'Ah non, pour une fois que j’ai du jeu', 'On joue, arrête de pleurer', 'Assume ta main {nom}'],
};
