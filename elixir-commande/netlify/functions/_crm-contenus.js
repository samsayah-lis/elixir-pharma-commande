export const EXPEDITEUR = "Elixir Pharma";

export const PIED_EMAIL = {
  raison_sociale: "",
  adresse: "",
  raison: "Vous recevez cette offre dans le cadre de notre relation professionnelle avec votre officine.",
  mention: "",
};

function appel(cle, delai, titre, ouverture, questions, proposition, conclusion, noter, condition = null) {
  const script = [
    "Objectif — " + titre,
    "Ouverture — Bonjour, ici {expediteur}. " + ouverture,
    "Questions — " + questions,
    "Proposition — " + proposition,
    "Conclusion — " + conclusion,
    "À noter — " + noter,
  ].join("\n");
  return { cle, delai, type: "appel", nature: "suivi", condition, titre, script, message: "", objet: "" };
}

function message(delai, nature, objet, texte) {
  return {
    cle: "message", delai, type: "whatsapp", nature, condition: null, titre: objet, objet,
    script: "", message: "Bonjour,\n" + texte + "\nBien cordialement,\n{expediteur}",
  };
}

function bilan(delai, titre, script, condition = null) {
  return { cle: "bilan", delai, type: "tache", nature: "suivi", titre, script, condition, message: "", objet: "" };
}

const reconquete = {
  silence: [
    appel("appel_courtoisie", 0, "Reprendre contact avec l’officine",
      "Cela fait quelque temps que nous n’avons pas échangé et je voulais prendre de vos nouvelles.",
      "Qui s’occupe des commandes en ce moment ? Comment vous organisez-vous pour les livraisons depuis notre dernier échange ?",
      "Je peux vérifier l’heure limite de commande pour la tournée qui vous convient.",
      "Quand puis-je vous rappeler pour confirmer cet horaire ? Si vous préférez en rester là, merci pour votre temps et bonne journée.",
      "Interlocuteur actuel, changement d’organisation, frein éventuel et date de rappel ou refus."),
    message(2, "offre", "Votre prochain réassort",
      "Pour votre prochain réassort, quelles références souhaitez-vous que je vérifie avant le passage de la tournée ?"),
    appel("relance", 3, "Repérer les besoins avant la prochaine tournée",
      "Je reviens vers vous pour savoir si un réassort serait utile à votre équipe.",
      "Qu’est-ce qui vous manque au comptoir en ce moment ? Pour quel jour en auriez-vous besoin ?",
      "Je peux consulter les disponibilités avec vous avant que vous passiez commande.",
      "Quel jour souhaitez-vous refaire le point ? Sinon, je vous laisse revenir vers moi. Bonne journée.",
      "Personne chargée du réassort, manquants, contrainte de délai et rappel convenu ou refus."),
    bilan(5, "Faire le point sur la reprise des commandes", "Vérifiez les commandes reçues et le suivi des demandes. Notez ce qui reste à régler."),
  ],
  risque: [
    appel("appel_courtoisie", 0, "Anticiper les difficultés de livraison",
      "Je voudrais vérifier que nos horaires de tournée conviennent toujours à votre équipe.",
      "À quel moment préparez-vous les commandes urgentes ? Comment faites-vous quand une demande arrive après le départ de notre tournée ?",
      "Je peux vérifier jusqu’à quelle heure vous pouvez transmettre une commande pour chaque tournée.",
      "À quel moment puis-je vous rappeler avec les horaires ? Si vous n’en avez pas besoin, je vous laisse travailler. Merci.",
      "Responsable des urgences, horaire difficile, vérification demandée et créneau retenu ou refus."),
    message(2, "offre", "Un réassort avant le départ de la tournée",
      "Quelles références souhaitez-vous que je vérifie en priorité pour un réassort sur la prochaine tournée ?"),
    appel("relance", 3, "Prévenir un retard de réassort",
      "Je vous appelle pour voir comment éviter un décalage entre la commande et le passage du livreur.",
      "Comment votre logiciel vous confirme-t-il la transmission ? À quel moment découvrez-vous les lignes manquantes ?",
      "Je peux reprendre avec vous l’heure d’envoi d’une commande et vérifier à quelle tournée elle a été rattachée.",
      "Quand vous conviendrait-il de vérifier cela ensemble ? Si tout est clair, je vous remercie et je vous laisse.",
      "Interlocuteur, retard ou manquant, contrôle demandé, rendez-vous ou refus."),
    bilan(5, "Vérifier la suite donnée aux contraintes de tournée", "Relisez les horaires convenus et les retours de l’équipe. Signalez tout retard encore sans réponse."),
  ],
  decrochage: [
    appel("diagnostic", 0, "Repérer un incident resté sans réponse",
      "Je voudrais m’assurer qu’aucun incident de livraison ou de facturation n’est resté sans réponse de notre part.",
      "Comment s’est passée la réception des derniers colis ? Quels écarts avez-vous relevés entre le bon et la facture ? Quelle réponse attendez-vous encore de nous ?",
      "Je peux retrouver le dossier à partir du bon de livraison et demander au service concerné de vous rappeler.",
      "Quel jour et à quelle heure souhaitez-vous être joint ? Si vous ne souhaitez pas de rappel, je le note. Merci pour ces précisions.",
      "Saisir le frein, la référence du bon, l’interlocuteur, le service à prévenir et la date choisie ou le refus."),
    message(2, "offre", "Vérification avant réassort",
      "Pour éviter un manquant lors du réassort, je peux vérifier le stock avant votre commande. Quelle référence dois-je contrôler en premier ?"),
    appel("point_etape", 8, "S’assurer que la réclamation a été traitée",
      "Je reviens sur le traitement des écarts de livraison ou de facturation.",
      "Quel retour avez-vous reçu de nos services ? Que reste-t-il à régulariser sur votre relevé ?",
      "Je peux vérifier où en est l’avoir demandé et vous transmettre la réponse du service de facturation.",
      "Quand souhaitez-vous avoir de mes nouvelles ? Si vous préférez en rester là, merci et bonne journée.",
      "Interlocuteur, frein levé ou persistant, avoir attendu, relance datée ou dossier clos."),
    bilan(10, "Vérifier la résolution de l’incident", "Relisez le frein saisi. Notez la réponse de l’officine et vérifiez si les commandes ont repris."),
  ],
  baisse: [
    appel("diagnostic", 0, "Comprendre l’évolution des achats",
      "Je voudrais vérifier si nos conditions de commande conviennent encore à votre façon de travailler.",
      "Comment répartissez-vous les achats entre votre groupement et les grossistes ? Qu’est-ce qui pèse le plus dans ce choix aujourd’hui ?",
      "Je peux reprendre une facture avec vous et vous expliquer les conditions appliquées à la commande.",
      "Quel jour vous arrangerait pour la revoir ? Si vous préférez ne pas être rappelé, je le note. Merci de votre aide.",
      "Saisir le frein, la personne qui décide des achats, la condition à éclaircir et le rendez-vous ou le refus."),
    message(2, "offre", "Les conditions de votre réassort",
      "Je peux vous préciser les conditions de réassort avant validation du panier. Sur quelle référence souhaitez-vous connaître le tarif ?"),
    appel("point_etape", 8, "Clarifier les conditions qui freinent les achats",
      "Je vous rappelle pour clarifier les conditions qui s’appliquent à votre panier.",
      "Qu’avez-vous pu vérifier sur votre dernière facture ? Quelle condition vous semble encore difficile à appliquer au quotidien ?",
      "Je peux comparer avec vous le libellé de la facture et celui du menu du site.",
      "Quand souhaitez-vous reprendre ce point ? Si vous avez votre réponse, je vous laisse. Merci et bonne journée.",
      "Acheteur, condition vérifiée, frein restant et suite datée ou fin du suivi."),
    bilan(10, "Faire le bilan des conditions examinées", "Vérifiez si l’officine a obtenu les précisions demandées et si ses commandes ont repris."),
  ],
  gamme: [
    appel("gamme", 0, "Comprendre pourquoi une gamme n’est plus livrée",
      "Je vous appelle au sujet d’une famille de produits que nous ne livrons plus à votre officine.",
      "Quelle place cette gamme occupe-t-elle encore dans vos rayons ? Comment la renouvelez-vous aujourd’hui ? Quelles références sont difficiles à obtenir ?",
      "Je peux chercher la présentation exacte dans notre catalogue et vérifier sa disponibilité.",
      "Quand puis-je vous rappeler avec le résultat ? Si vous ne souhaitez pas de rappel, j’en prends note. Merci de votre temps.",
      "Nommer la gamme avant les questions. Noter le responsable du rayon, le frein, la présentation et la date de retour ou le refus."),
    appel("relance", 5, "Vérifier la présentation recherchée",
      "Je reviens sur la gamme que votre équipe recherchait pour le rayon.",
      "Quel conditionnement convient à votre débit ? Qu’est-ce qui vous empêche de le retrouver dans votre logiciel ?",
      "Je peux vous lire le code de la présentation pour que nous comparions les deux fiches.",
      "Quel jour conviendrait à votre responsable de rayon pour cet essai ? Sinon, merci de votre temps et bonne journée.",
      "Responsable, conditionnement, difficulté de recherche et essai convenu ou refus."),
  ],
  perdue: [
    appel("responsable", 0, "Comprendre ce qui a conduit l’officine à changer d’organisation",
      "Je reprends contact pour comprendre ce que vous avez vécu avec notre service, sans vous solliciter pour une commande.",
      "Qu’est-ce qui a le plus compté dans votre décision de changer d’organisation ? Avec le recul, qu’auriez-vous attendu de notre part ?",
      "Si vous le souhaitez, je peux transmettre votre retour au responsable du service concerné et vous tenir au courant de sa réponse.",
      "Quand préférez-vous que je revienne vers vous ? Si vous souhaitez en rester là, je respecte votre choix. Merci pour votre franchise.",
      "Interlocuteur, motif de départ dans ses mots, accord pour transmettre, date de retour ou refus de contact."),
    { cle: "visite", delai: 5, type: "visite", nature: "suivi", condition: "enjeu_visite",
      titre: "Revoir les conditions de collaboration à l’officine", message: "", objet: "",
      script: "Confirmez le rendez-vous avant de vous déplacer. Reprenez la difficulté signalée. Écoutez les attentes de l’équipe, convenez d’une suite et consignez les engagements de chacun." },
    message(5, "offre", "Une possibilité de dépannage",
      "Si vous envisagez de refaire appel à nous pour un dépannage, souhaitez-vous que je vérifie la disponibilité d’une référence ?"),
    bilan(10, "Consigner le motif de départ", "Vérifiez si l’officine a repris ses commandes. Notez le motif de perte communiqué ou indiquez qu’il reste inconnu."),
  ],
  essai: [
    appel("reactivation", 0, "Comprendre ce que l’essai a apporté",
      "Je voudrais savoir si notre livraison a répondu à vos attentes lors de votre essai.",
      "Dans quelles circonstances avez-vous fait appel à nous ? Comment s’est passée la commande, de la saisie à la réception ?",
      "Je peux reprendre le bon avec vous et vérifier le délai entre la transmission et le départ du colis.",
      "Quand souhaitez-vous en reparler ? Si c’était un besoin ponctuel, merci d’avoir pris le temps de me répondre. Bonne journée.",
      "Personne qui a fait l’essai, besoin initial, difficulté, date de suivi ou absence de suite."),
    message(2, "offre", "Après votre essai",
      "Pour une prochaine commande, souhaitez-vous que je vérifie si la même présentation est disponible ?"),
  ],
};

const lancement = {
  inscrite_recente: [
    appel("bienvenue", 0, "Préparer la première commande",
      "Votre compte vient d’être ouvert et je vous appelle pour vous aider à préparer votre première commande.",
      "Où en êtes-vous de la première connexion au site ? Comment votre équipe transmet-elle les commandes depuis le logiciel de l’officine ? Quel horaire de livraison vous conviendrait ?",
      "Je peux vérifier votre tournée et le minimum de commande, puis préparer le panier avec vous. Vous décidez quand le valider.",
      "Quel jour et à quelle heure préférez-vous que je vous accompagne ? Si vous préférez essayer de votre côté, je vous laisse la main. Bonne journée.",
      "Interlocuteur, frein et rendez-vous ou refus. Dans « Prête à commander ? », vérifier la tournée, l’accès au site et le logiciel. Signaler tout blocage."),
    message(2, "suivi", "Bienvenue sur le site",
      "Bienvenue à toute l’équipe. À quel moment puis-je vous guider pour votre première connexion ?"),
    appel("accompagnement", 3, "Guider la préparation du panier",
      "Je vous appelle pour vous aider à aller jusqu’au récapitulatif de votre première commande.",
      "Qu’affiche votre écran quand vous ouvrez le panier ? Quelle indication vous manque avant de pouvoir le valider ?",
      "Je peux parcourir le récapitulatif avec vous et vous montrer où vérifier le minimum de commande.",
      "Quand souhaitez-vous reprendre la saisie ensemble ? Si vous êtes à l’aise pour la suite, merci et bonne journée.",
      "Personne à l’écran, étape atteinte, blocage et reprise prévue ou fin de l’aide."),
    appel("relance", 5, "Vérifier la transmission depuis le logiciel",
      "Je voudrais vérifier que votre équipe peut nous transmettre une commande depuis son poste habituel.",
      "Comment sélectionnez-vous le destinataire dans le logiciel ? Quel message voyez-vous au moment de la transmission ?",
      "Je peux relever le message d’erreur et demander à notre assistance de vous rappeler devant le poste.",
      "Quand serez-vous devant le poste ? Si vous n’avez plus besoin d’aide, merci et bon courage pour la journée.",
      "Utilisateur, difficulté de transmission sans identifiant ni mot de passe, rappel demandé ou refus."),
    appel("dernier_contact", 10, "Terminer la mise en route du compte",
      "Je fais un dernier point sur la prise en main du compte par votre équipe.",
      "Qui prendra le relais pour les commandes ? De quelles indications cette personne a-t-elle encore besoin ?",
      "Je peux lui transmettre un récapitulatif des horaires de tournée et des étapes de connexion.",
      "Quand cette personne préfère-t-elle être jointe ? Sinon, je vous laisse nous recontacter au besoin. Merci pour votre accueil.",
      "Relais dans l’équipe, difficulté restante, accord et date de contact ou arrêt du suivi."),
  ],
  inscrite_tiede: [
    appel("accueil", 0, "Lever un obstacle à la première commande",
      "Votre compte est ouvert depuis quelque temps et je voulais voir ce qui pourrait faciliter votre première commande.",
      "Qu’aviez-vous prévu de faire avec ce compte ? Où en êtes-vous du réglage du logiciel ? Comment le minimum de commande s’intègre-t-il à vos achats ?",
      "Je peux vérifier le minimum applicable et vous guider pour préparer un panier sans l’envoyer.",
      "Quand auriez-vous un moment pour cet essai ? Si le projet est en attente, je vous laisse reprendre contact. Merci.",
      "Interlocuteur, usage envisagé, frein technique ou minimum, date d’essai ou refus."),
    message(5, "suivi", "Un essai sans validation",
      "Quel créneau vous conviendrait pour vérifier ensemble le réglage de votre logiciel sans envoyer de commande ?"),
    appel("dernier_contact", 10, "Décider de la suite de l’essai",
      "Je vous appelle une dernière fois pour savoir si vous avez encore besoin d’aide avant de démarrer.",
      "Qu’est-ce qui a avancé dans la préparation du poste de commande ? Quelle étape dépend encore de votre assistance informatique ?",
      "Je peux vous envoyer les indications de paramétrage à transmettre à la personne qui suit votre logiciel.",
      "À quelle date souhaitez-vous que je reprenne contact ? Sans date de votre part, je vous laisse revenir vers nous. Merci.",
      "Référent du logiciel, étape en attente, transmission à faire, date ou arrêt des rappels."),
  ],
  inscrite_ancienne: [
    appel("interet", 0, "Vérifier si le projet est toujours d’actualité",
      "Votre inscription remonte à quelque temps et je voudrais savoir si l’équipe souhaite toujours utiliser ce compte.",
      "Quel était le projet au moment de l’inscription ? Qu’est-ce qui a changé depuis dans l’équipe ou la répartition des achats ?",
      "Je peux vérifier avec vous qui doit recevoir les instructions de première connexion avant de les renvoyer.",
      "Quand préférez-vous reprendre ce projet ? S’il est abandonné, j’en prends note et je vous remercie pour votre temps.",
      "Titulaire ou interlocuteur actuel, raison du report, date choisie ou abandon du projet."),
    message(2, "suivi", "Reprendre votre inscription",
      "Je reste disponible pour reprendre les démarches d’accès au compte. Souhaitez-vous recevoir à nouveau les instructions de connexion ?"),
  ],
  demarrage: [
    message(1, "suivi", "Votre première commande",
      "Merci pour votre première commande. Comment s’est passée la réception à l’officine ?"),
    appel("point_etape", 20, "Vérifier les premières livraisons et faire découvrir les gammes",
      "Je voudrais m’assurer que les premières livraisons se sont bien passées pour votre équipe.",
      "Comment se déroule la réception à l’heure de la tournée ? Quels écarts avez-vous constatés en pointant les colis ? Quelles gammes avez-vous eu du mal à retrouver sur le site ?",
      "Je peux reprendre un bon avec vous, puis vous montrer où trouver les gammes utiles à l’équipe.",
      "Quand souhaitez-vous faire cette vérification ? Si tout est en ordre, merci pour votre accueil et bonne journée.",
      "Personne qui réceptionne, frein, gammes présentées, vérification datée ou fin du suivi.", "score_faible"),
    bilan(5, "Faire le bilan du démarrage", "Vérifiez les suites de l’appel et les commandes reçues. Notez les difficultés encore ouvertes.", "score_faible"),
  ],
  a_consolider: [
    appel("elargissement", 0, "Faire connaître les gammes complémentaires",
      "Après vos premières commandes, je voulais vous faire découvrir les gammes que vous cherchez encore ailleurs.",
      "Quelles familles commandez-vous à part par habitude ? Sur lesquelles vous serait-il utile de pouvoir regrouper les livraisons ?",
      "Je peux vous montrer où trouver la gamme de votre choix et vérifier les conditionnements disponibles.",
      "Quand pourrions-nous parcourir cette rubrique ensemble ? Si votre organisation vous convient, merci et bonne journée.",
      "Acheteur, gamme, frein au regroupement et rendez-vous ou refus. Préparer l’appel avec les références suggérées — {produits}"),
    appel("suivi", 10, "Vérifier l’intérêt de regrouper les livraisons",
      "Je reviens sur la possibilité de réunir plusieurs gammes dans une même livraison.",
      "Quelles présentations avez-vous retrouvées au catalogue ? Qu’est-ce qui justifie encore une commande séparée pour votre équipe ?",
      "Je peux vérifier si les références retenues peuvent partir sur la même tournée.",
      "Quand aimeriez-vous connaître la réponse ? Si vous gardez vos commandes séparées, je vous remercie et je vous laisse.",
      "Responsable, conditionnement ou contrainte de tournée, décision et date de retour ou refus."),
  ],
};

const developpement = {
  potentiel: [
    appel("revue", 0, "Repérer les gammes utiles à l’officine",
      "Je vous appelle pour voir quelles gammes vous pourriez regrouper dans une même commande chez nous.",
      "Quels achats devez-vous encore faire séparément ? Pour quelles références est-ce surtout une question de disponibilité ? Quelle place tient votre groupement dans ces choix ?",
      "Je peux partir d’une référence de votre choix, vérifier son conditionnement et vous envoyer le lien du menu correspondant.",
      "Quand souhaitez-vous que je vous présente ce menu ? Si vous préférez garder votre organisation actuelle, je vous remercie et je vous laisse.",
      "Interlocuteur, gamme citée, frein, accord pour l’envoi et date de rappel ou refus. Pour préparer l’appel uniquement, consulter les écarts aux pharmacies semblables — {ecarts}\nRéférences à examiner selon les besoins exprimés — {produits}"),
    message(5, "offre", "Une sélection pour votre officine",
      "Pour regrouper vos achats, sur quelle gamme souhaitez-vous recevoir une sélection de références disponibles chez nous ?"),
    appel("suivi", 10, "Recueillir l’avis de l’équipe sur la sélection",
      "Je reviens vers vous pour savoir quelles références méritent de figurer dans votre prochaine commande groupée.",
      "Quelles présentations correspondent à la place disponible en rayon ? Qu’est-ce qui vous ferait écarter les autres ?",
      "Je peux limiter la sélection aux formats que vous utilisez et vérifier leur disponibilité avant votre réassort.",
      "Quand préférez-vous revoir cette liste ? Si vous n’en avez pas l’usage, merci pour votre avis et bonne journée.",
      "Personne consultée, formats retenus ou écartés, frein et date de révision ou refus."),
    bilan(15, "Faire le bilan de la revue", "Comparez les demandes aux suites données. Notez les références retenues et les points restant à traiter."),
  ],
};

export const PLANS_DEFAUT = {
  reconquete: { nom: "Reconquête", modele: "reconquete", etapes: reconquete },
  lancement: { nom: "Lancement", modele: "lancement", etapes: lancement },
  developpement: { nom: "Développement", modele: "developpement", etapes: developpement },
};

const objection = (objection, reponse) => ({ objection, reponse });

export const OBJECTIONS = {
  silence: [
    objection("Je suis au comptoir, je n’ai pas le temps.", "Je vous laisse avec vos patients. Quel moment serait plus calme pour vous ?"),
    objection("Nous étions fermés pour congés.", "Merci de me le préciser. Souhaitez-vous que je vérifie les horaires de tournée pour la reprise ?"),
    objection("Ce n’est plus moi qui passe les commandes.", "Merci de me prévenir. À qui puis-je m’adresser désormais pour les livraisons ?"),
  ],
  risque: [
    objection("Le livreur passe en pleine affluence.", "Quel créneau vous gêne le plus ? Je peux vérifier les autres passages possibles sans vous garantir de changement."),
    objection("Je découvre les ruptures trop tard.", "Je peux reprendre une transmission avec vous pour repérer quand le retour de disponibilité arrive dans votre logiciel."),
    objection("Je suis déjà livrée par mon grossiste le matin.", "Je le note. Pour quel autre moment de la journée auriez-vous éventuellement besoin d’un relais ?"),
  ],
  decrochage: [
    objection("J’ai déjà signalé les manquants.", "Je vais rechercher votre demande pour vous éviter de tout répéter. De quel bon de livraison s’agissait-il ?"),
    objection("J’attends toujours mon avoir.", "Je peux demander à la facturation où en est le dossier avant de vous annoncer une date."),
    objection("On m’avait promis un rappel.", "Je regrette que vous ayez dû attendre. Je peux reprendre le dossier et vous rappeler moi-même pour faire le point."),
  ],
  baisse: [
    objection("Vos prix sont trop élevés.", "Sur quelle ligne avez-vous constaté l’écart ? Je peux vérifier le tarif appliqué, sans vous promettre de remise."),
    objection("Mon groupement fixe mes conditions d’achat.", "Je comprends. Quelles commandes restent à votre appréciation ?"),
    objection("Le minimum est trop élevé pour nos besoins.", "Je peux vérifier le minimum applicable à votre officine avant que vous prépariez un panier."),
  ],
  gamme: [
    objection("Cette gamme ne se vend plus chez nous.", "Merci, je note que vous l’avez retirée du rayon. Je n’insiste pas."),
    objection("Vous n’avez jamais le bon format.", "Quel conditionnement recherchez-vous ? Je peux contrôler la présentation exacte avant de vous répondre."),
    objection("Nous achetons cette gamme en direct.", "Je respecte cette organisation. Souhaitez-vous seulement savoir où retrouver la gamme en cas de dépannage ?"),
  ],
  perdue: [
    objection("J’ai changé de grossiste et je ne reviendrai pas.", "Je respecte votre décision. Si vous souhaitez me dire ce qui a pesé dans ce choix, je vous écoute."),
    objection("J’ai déjà tout expliqué et rien n’a changé.", "Je regrette que votre démarche soit restée sans effet. Avec votre accord, je reprendrai vos échanges précédents sans vous demander de les répéter."),
    objection("Je ne veux plus être contactée.", "Je prends note de votre refus et je le transmets pour que les sollicitations cessent. Merci de me l’avoir dit."),
  ],
  essai: [
    objection("C’était juste pour me dépanner.", "Merci de me le préciser. Je vous laisse reprendre contact si le besoin se représente."),
    objection("Le colis est arrivé après le départ du patient.", "Je suis désolée pour ce retard. Je peux vérifier le parcours du colis à partir du bon, sans information sur le patient."),
    objection("L’essai m’a pris trop de temps.", "Quelle étape vous a ralenti ? Je peux vous montrer comment retrouver la commande dans votre historique."),
  ],
  inscrite_recente: [
    objection("Je n’ai pas reçu mes accès.", "Vérifions l’adresse professionnelle prévue pour l’envoi. Je peux demander un nouvel envoi sans connaître votre mot de passe."),
    objection("Vous n’apparaissez pas dans mon logiciel.", "Quel logiciel utilisez-vous ? Je peux demander à notre assistance de vous guider pour le paramétrage."),
    objection("Je ne sais pas si mon panier atteint le minimum.", "Je peux vérifier le minimum applicable et le comparer avec vous au récapitulatif avant validation."),
  ],
  inscrite_tiede: [
    objection("Nous n’avons pas trouvé le temps de faire un essai.", "Quel jour la personne qui prépare les commandes serait-elle disponible pour un essai sans envoi ?"),
    objection("J’attends le passage de mon informaticien.", "Je peux vous transmettre les indications à lui remettre le jour de son intervention."),
    objection("Je ne sais pas quelle tournée dessert l’officine.", "Je peux vérifier le circuit prévu pour votre adresse avant que vous engagiez une commande."),
  ],
  inscrite_ancienne: [
    objection("C’est l’ancien titulaire qui avait ouvert le compte.", "Merci de me prévenir. Je vais signaler le changement pour vérification avant toute démarche d’accès."),
    objection("Nous avons abandonné ce projet.", "Je le note et je mets fin aux rappels sur cette inscription. Merci pour votre réponse."),
    objection("Je ne retrouve plus le courriel d’ouverture.", "Je peux vous guider dans la récupération de l’accès après vérification des coordonnées de l’officine."),
  ],
  demarrage: [
    objection("Il manquait des articles dès la première livraison.", "Reprenons le bon pour identifier les lignes manquantes. Je peux transmettre la demande au service des livraisons."),
    objection("Je n’arrive pas à rapprocher la facture du bon.", "Je peux reprendre les références des documents avec vous et signaler tout écart à la facturation."),
    objection("L’équipe ne retrouve pas les gammes sur le site.", "Quelle rubrique cherchiez-vous ? Je peux vous guider à partir du menu du site."),
  ],
  a_consolider: [
    objection("Chaque rayon passe ses propres commandes.", "Qui faudrait-il associer à la vérification des formats pour le rayon concerné ?"),
    objection("Je préfère séparer les livraisons.", "Je garde cette préférence en tête. Je vous laisse revenir vers moi si votre organisation évolue."),
    objection("Je ne connais qu’une partie de votre catalogue.", "Quelle gamme cherchez-vous le plus souvent ailleurs ? Je peux vous montrer où la retrouver."),
  ],
  potentiel: [
    objection("Je passe par mon groupement pour ces gammes.", "Je respecte vos engagements. Sur quelles références gardez-vous le choix du circuit d’achat ?"),
    objection("Je n’ai pas de place pour élargir le rayon.", "Restons sur les références que vous tenez déjà. Je peux vérifier si nous avons les mêmes formats."),
    objection("Je ne veux pas recevoir tout le catalogue.", "Je peux limiter l’envoi à la rubrique que vous choisissez. Sans votre accord, je ne vous envoie rien."),
  ],
};

function ligne(canal, decalage, heure, audience = "cibles", taille = null) {
  return { canal, decalage, heure, audience, taille };
}

export const MODELES_PLANNING = [
  { code: "lancement", nom: "Lancement d'une offre", lignes: [
    ligne("site", 0, "09:00", "toutes"),
    ligne("whatsapp_groupe", 0, "10:00", "groupe"),
    ligne("telephone", 1, "10:00", "cibles", 15),
    ligne("push", 2, "11:00"),
    ligne("whatsapp", 3, "14:00"),
    ligne("email", 5, "10:00"),
    ligne("whatsapp_groupe", 8, "10:00", "groupe"),
    ligne("colis", 8, "11:00", "toutes"),
  ] },
  { code: "decouverte", nom: "Découverte d’une référence", lignes: [
    ligne("whatsapp_groupe", 0, "10:00", "groupe"),
    ligne("push", 2, "11:00"),
    ligne("telephone", 4, "14:00", "cibles", 10),
  ] },
  { code: "officine", nom: "Présentation en officine", lignes: [
    ligne("telephone", 0, "10:00", "cibles", 10),
    ligne("visite", 3, "14:00", "cibles", 5),
    ligne("push", 5, "11:00"),
  ] },
];

function textes(offre, presentation, { signature = "", lien = true } = {}) {
  return {
    offre_prix: { titre: "Conditions tarifaires", corps: "{accroche}\n" + offre + signature },
    mise_en_avant: { titre: "À découvrir au catalogue", corps: "{accroche}\n" + presentation + signature },
    medicament: { titre: "Tarif et disponibilité", corps: "{produit} — {prix}\n{conditions}\nJusqu’au {fin}" + (lien ? "\n{lien}" : "") + signature },
  };
}

function guideCommercial(sujet) {
  return appel("presentation", 0, "Vérifier l’intérêt pour {produit}",
    "Je vous appelle au sujet de {produit}.",
    "Quelle place cette référence aurait-elle dans votre rayon ? Quel format conviendrait à votre équipe ?",
    sujet, "Quand souhaitez-vous en reparler ? Si vous préférez en rester là, merci et bonne journée.",
    "Interlocuteur, frein, format et date de rappel ou refus.").script;
}

export const TEXTES_CANAUX = {
  site: textes("{produit} — {prix} jusqu’au {fin}.\n{conditions}\n{lien}",
    "Consultez la fiche de {produit} dans votre catalogue.\n{lien}"),
  whatsapp_groupe: textes("Bonjour,\nConsultez le tarif de {produit} valable jusqu’au {fin}.\n{prix}\n{conditions}\n{lien}",
    "Bonjour,\nRetrouvez la fiche de {produit} dans le catalogue.\n{lien}", { signature: "\n{expediteur}" }),
  push: textes("{produit} — {prix}\n{conditions}\nJusqu’au {fin}.", "Retrouvez {produit} dans votre catalogue.", { lien: false }),
  email: textes("Bonjour,\nConsultez les conditions de commande de {produit} jusqu’au {fin}.\nTarif — {prix}\n{conditions}\n{lien}",
    "Bonjour,\nDécouvrez les présentations de {produit} dans la fiche du catalogue.\n{lien}", { signature: "\n{expediteur}" }),
  whatsapp: textes("Bonjour,\nVoici le tarif de {produit} jusqu’au {fin}.\n{prix}\n{conditions}\n{lien}",
    "Bonjour,\nVous pouvez consulter la fiche de {produit} ici.\n{lien}", { signature: "\n{expediteur}" }),
  telephone: textes(guideCommercial("Je peux vous présenter les conditions en vigueur jusqu’au {fin}. Tarif — {prix}.\n{conditions}"),
    guideCommercial("Je peux parcourir la fiche du catalogue avec vous.")),
  visite: textes("Présentez {produit} à l’équipe sur rendez-vous. Vérifiez ensemble les conditions. Tarif — {prix}.\n{conditions}\nFin le {fin}.",
    "Sur rendez-vous, présentez la fiche de {produit}. Recueillez les questions de l’équipe et convenez d’une suite."),
  colis: textes("{produit} — {prix}\n{conditions}\nRetrouvez cette offre sur le site jusqu’au {fin}.\n{lien}",
    "Votre catalogue en ligne présente {produit}. Consultez la fiche complète sur le site.\n{lien}"),
};

function dateDecalee(date, jours) {
  const jour = new Date(date + "T00:00:00Z");
  jour.setUTCDate(jour.getUTCDate() + jours);
  return jour.toISOString().slice(0, 10);
}

function horsWeekend(date) {
  const jour = new Date(date + "T00:00:00Z").getUTCDay();
  return dateDecalee(date, jour === 6 ? 2 : jour === 0 ? 1 : 0);
}

export function promotionsSuggerees(candidats, { date, prochainOuvre = horsWeekend, textes = {} }) {
  const produits = candidats.map(c => c.produit).filter(p => p.classe === "hors_medicament");
  if (!produits.length) return [];
  return ["whatsapp_groupe", "telephone", "push"].map((canal, i) => {
    const { id, cip, nom } = produits[i % produits.length];
    const debut = prochainOuvre(dateDecalee(date, 7 + 14 * i));
    return {
      promotion: {
        nom: ("Mise en avant · " + nom).slice(0, 120), type: "mise_en_avant", debut, fin: prochainOuvre(dateDecalee(debut, 13)),
        produits: [{ id, cip, nom }], canaux: [canal],
        audience: {
          taille: 100, inclure_acheteuses: false, departements: [],
          exclusions: { plan_perdue: true, plan_decrochage: true, refus_recent: true, inscrites: true },
        },
      },
      messages: [{
        canal, lien: "/?cip=" + cip, date_prevue: debut, heure_prevue: "10:00", audience: canal === "whatsapp_groupe" ? "groupe" : "cibles",
        ...(textes[canal]?.mise_en_avant ?? TEXTES_CANAUX[canal].mise_en_avant),
      }],
    };
  });
}
