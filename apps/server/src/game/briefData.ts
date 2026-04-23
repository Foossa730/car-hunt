// Pools of punchlines for the brief generator.
// Each category has many variants so a session of 5 rounds rarely repeats.
// Tone: drôle, populaire, un peu beauf assumé quand il faut.

import type { BriefCategory } from '@car-hunt/shared';

export interface BriefTemplate {
  category: BriefCategory;
  lines: string[];
  // Ranges for criteria. mode + [min, max] random range.
  price: { mode: 'max' | 'target'; range: [number, number] };
  mileage: { mode: 'max' | 'target'; range: [number, number] };
  year: { mode: 'min' | 'target'; range: [number, number] };
  power: { mode: 'min' | 'max' | 'target'; range: [number, number] };
}

export const BRIEF_TEMPLATES: BriefTemplate[] = [
  {
    category: 'family',
    lines: [
      "J'ai 3 gosses, je veux partir en vacances sans finir sur la bande d'arrêt d'urgence.",
      "Belle-mère à l'arrière, deux sièges bébé, chien dans le coffre. Trouve-moi un truc qui encaisse.",
      "Madame veut un break. Monsieur veut survivre au crédit. Compromis obligatoire.",
      "Trajet école + supermarché + weekend beaux-parents. Que du glamour.",
      "Objectif : caser une poussette, un carton de couches et ma dignité dans le coffre.",
    ],
    price: { mode: 'max', range: [12000, 25000] },
    mileage: { mode: 'max', range: [80000, 150000] },
    year: { mode: 'min', range: [2015, 2019] },
    power: { mode: 'min', range: [100, 140] },
  },
  {
    category: 'premium',
    lines: [
      "Je veux arriver au resto et que le voiturier me regarde avec respect.",
      "Budget sérieux, j'attends cuir, cockpit, et ambiance feutrée.",
      "Je veux une auto premium, pas une caisse de vendeur qui a fini son quota.",
      "Je veux le genre de bagnole qu'on gare devant un palace sans faire tache.",
      "Silencieuse, confortable, badgée. Bref, je veux qu'elle en impose sans hurler.",
    ],
    price: { mode: 'max', range: [35000, 75000] },
    mileage: { mode: 'max', range: [60000, 120000] },
    year: { mode: 'min', range: [2019, 2022] },
    power: { mode: 'min', range: [180, 280] },
  },
  {
    category: 'sport',
    lines: [
      "Je veux une caisse qui pousse. Vraiment.",
      "Objectif circuit le dimanche, boulot le lundi, sourire toute la semaine.",
      "Je veux entendre le turbo siffler et mes potes gueuler 'vas-y mollo'.",
      "Je veux une sportive qui colle au siège, pas un SUV déguisé.",
      "Boîte courte, moteur joueur, et tant pis pour les gendarmes.",
    ],
    price: { mode: 'max', range: [25000, 55000] },
    mileage: { mode: 'max', range: [90000, 140000] },
    year: { mode: 'min', range: [2016, 2020] },
    power: { mode: 'min', range: [250, 400] },
  },
  {
    category: 'utility',
    lines: [
      "Je déménage pour la 4ème fois cette année. Il me faut du volume.",
      "Artisan du bâtiment, je veux pouvoir charger une échelle et deux seaux de peinture.",
      "Je cherche un utilitaire qui ne me coûte pas un rein en carburant.",
      "Fourgon, plateau, ce que tu veux. Mais ça doit bosser.",
    ],
    price: { mode: 'max', range: [10000, 22000] },
    mileage: { mode: 'max', range: [120000, 200000] },
    year: { mode: 'min', range: [2014, 2018] },
    power: { mode: 'min', range: [95, 130] },
  },
  {
    category: 'daily',
    lines: [
      "Métro-boulot-dodo, mais en mieux. Fiable, sobre, tranquille.",
      "Une daily sans prise de tête, qui démarre le matin et ne me ruine pas à la pompe.",
      "Je veux pas me poser de questions. Juste une caisse qui roule.",
      "Petite citadine, conso minime, et assurance pas indécente.",
    ],
    price: { mode: 'max', range: [8000, 16000] },
    mileage: { mode: 'max', range: [90000, 150000] },
    year: { mode: 'min', range: [2016, 2020] },
    power: { mode: 'target', range: [90, 120] },
  },
  {
    category: 'high_mileage',
    lines: [
      "Je fais 45 000 km par an. Il me faut un tank à gasoil.",
      "Représentant commercial, autoroute tous les jours. La voiture, c'est mon bureau.",
      "Je veux un diesel increvable, pas un jouet.",
      "Objectif : 300 000 km sans broncher.",
    ],
    price: { mode: 'max', range: [18000, 32000] },
    mileage: { mode: 'max', range: [150000, 220000] },
    year: { mode: 'min', range: [2017, 2020] },
    power: { mode: 'min', range: [140, 190] },
  },
  {
    category: 'young_license',
    lines: [
      "Permis en poche, budget minuscule, parents inquiets.",
      "Première voiture. Je veux pas finir dans un poteau le premier mois.",
      "Petit budget, petite puissance, gros sourire.",
      "Ma mère a dit 'pas plus de 100 chevaux'. Défi accepté.",
    ],
    price: { mode: 'max', range: [3500, 8000] },
    mileage: { mode: 'max', range: [120000, 180000] },
    year: { mode: 'min', range: [2010, 2015] },
    power: { mode: 'max', range: [90, 115] },
  },
  {
    category: 'keke',
    lines: [
      "Je veux sortir l'auto la nuit pour faire le malin devant le McDo.",
      "Objectif : tour de rond-point à 23h, vitres ouvertes, basses à fond.",
      "Je veux une caisse qui fait retourner les têtes, même si c'est pour de mauvaises raisons.",
      "Jantes obligatoires, échappement sportif apprécié, goût discutable assumé.",
      "Je veux qu'on me regarde. Peu importe pourquoi.",
    ],
    price: { mode: 'max', range: [8000, 18000] },
    mileage: { mode: 'max', range: [140000, 220000] },
    year: { mode: 'min', range: [2008, 2014] },
    power: { mode: 'min', range: [160, 230] },
  },
  {
    category: 'mountain',
    lines: [
      "Je veux une caisse pour aller au ski sans me faire humilier sur le parking.",
      "4 roues motrices obligatoires. Je veux pas finir en marche arrière dans un sapin.",
      "Chalet, chaînes, coffre de toit. Le package complet.",
      "Weekend Chamonix tous les 15 jours. Il faut que ça suive.",
    ],
    price: { mode: 'max', range: [20000, 45000] },
    mileage: { mode: 'max', range: [80000, 140000] },
    year: { mode: 'min', range: [2017, 2021] },
    power: { mode: 'min', range: [160, 230] },
  },
  {
    category: 'roadtrip',
    lines: [
      "Un mois sur la route, de la Bretagne à la Croatie. Faut que ça tienne.",
      "Road trip prévu cet été. Confort autoroute obligatoire.",
      "Je veux une caisse qui avale les kilomètres en silence.",
      "Je pars en vacances avec la famille. Pas le droit à l'échec.",
    ],
    price: { mode: 'max', range: [15000, 30000] },
    mileage: { mode: 'max', range: [100000, 160000] },
    year: { mode: 'min', range: [2016, 2020] },
    power: { mode: 'min', range: [120, 170] },
  },
  {
    category: 'business',
    lines: [
      "Rendez-vous client demain. Je veux arriver en costume et en berline.",
      "Je veux un truc sobre, classe, qui inspire confiance au premier coup d'œil.",
      "Pas de flash, pas de chrome kitsch. Juste du sérieux.",
      "Je veux que mes clients me prennent au sérieux dès le parking.",
    ],
    price: { mode: 'max', range: [25000, 45000] },
    mileage: { mode: 'max', range: [80000, 130000] },
    year: { mode: 'min', range: [2019, 2022] },
    power: { mode: 'min', range: [150, 220] },
  },
  {
    category: 'jackpot',
    lines: [
      "Je viens de toucher un gros billet, je veux une caisse premium qui claque.",
      "Héritage tombé du ciel. Je me fais plaisir, un point c'est tout.",
      "Bonus annuel reçu. Je veux du cheval, du cuir, et du regard envieux.",
      "J'ai gagné au grattage. Genre vraiment. Je flambe un peu.",
      "Ma boîte vient d'être rachetée. Objectif : caisse de fou.",
    ],
    price: { mode: 'max', range: [60000, 120000] },
    mileage: { mode: 'max', range: [50000, 100000] },
    year: { mode: 'min', range: [2020, 2023] },
    power: { mode: 'min', range: [300, 500] },
  },
  {
    category: 'showoff',
    lines: [
      "Je veux une bagnole qui en jette à la sortie du mariage.",
      "Mon cousin a une Série 3. Je veux mieux. Beaucoup mieux.",
      "Objectif : faire fermer le clapet de mon beau-frère à Noël.",
      "Je veux impressionner. Point.",
      "Je veux qu'on dise 'oh putain' quand je me gare.",
    ],
    price: { mode: 'max', range: [40000, 90000] },
    mileage: { mode: 'max', range: [70000, 120000] },
    year: { mode: 'min', range: [2018, 2022] },
    power: { mode: 'min', range: [250, 400] },
  },
];
