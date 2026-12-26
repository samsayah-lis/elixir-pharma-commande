# Plans d’action et communications du CRM

## Fonctionnement

La mise en ligne ne déclenche aucun contact. Le calcul de nuit lit Odoo, enregistre les séries de ventes, reprend l’historique, calcule les indications et actualise les nouveaux champs des comptes existants. Il ne crée à lui seul ni compte, ni inscription, ni activité, ni message. Les trois plans restent en préparation.

Le calcul propose au plus un plan par pharmacie des départements 14, 27, 28, 60, 75, 76, 78, 91, 92, 93, 94 et 95. Un blocage, un refus global, un archivage ou une exclusion de la cible ou du territoire écarte la pharmacie des plans et promotions. Une officine débloquée peut revenir dès le prochain calcul. Quand Lancement est actif, la fiche d’une inscrite sans commande depuis 180 jours au plus est créée même en cas de département inconnu, mais la pharmacie reste hors des plans, classée « hors territoire », tant que le département manque.

Le CRM vérifie les refus à l’ouverture de chaque action de plan ou de promotion et affiche « Ne pas contacter » si besoin. Avant un contact hors CRM, consulter « Sollicitations » sur la fiche du compte ; avant un envoi groupé hors CRM, la liste Communication › « Refus en cours » (tous les refus, filtre par moyen, « Exporter la liste » ; aussi dans Réglages › Canaux pour un administrateur). En lecture seule, demander cette vérification à l’équipe. Une notification envoyée depuis l’admin du site, un mailing ou un message personnel ne lisent pas les refus du CRM.

Dans « Sollicitations », choisir « Enregistrer un refus » et le moyen concerné. Seul un administrateur peut choisir « Tous les moyens » avec un motif, ou « Lever ce refus » avec un motif et une confirmation. Pour un refus par lien, exiger une demande datée de la pharmacie. Déplier « Refus levés » pour consulter l’historique. Après un STOP sur WhatsApp, choisir « Ne plus contacter » sur la ligne d’envoi, même après diffusion.

Un refus prend effet tout de suite pour l’e-mail, WhatsApp et le téléphone. Pour une notification déjà programmée le jour même, il prend effet au plus tard le lendemain.

| Plan | Usage | Durée d’observation initiale |
| --- | --- | --- |
| Reconquête | Comprendre un silence, un recul ou un départ, reprendre un essai sans suite | 60 jours |
| Lancement | Accompagner une inscription et les premières commandes | 90 jours |
| Développement | Examiner les besoins à partir des achats courants et du fond de rayon | 90 jours |

Une inscription conserve la séquence en vigueur à son entrée. Les changements de texte valent pour les entrées suivantes. En préparation, modifier les étapes ou leurs textes exige une nouvelle relecture. Après le démarrage, confirmer la relecture en enregistrant ces modifications. Les actions en cours passent avant les nouvelles inscriptions dans la capacité commune de chaque personne. Le surplus prend le premier jour ouvré où la personne a de la place, dans les cinq prochains par défaut. Sinon, il reste en file d’attente.

Le premier geste est un appel à l’officine. Seul le démarrage après première facture suit un calendrier particulier. Le message est prévu à J1, l’appel à J21 et le bilan à J26, en jours calendaires. Un message déjà dépassé à l’entrée est omis. L’appel et le bilan dépendent d’une prévision strictement sous la médiane. Le 21e jour se compte à la date des données du calcul, pas à la date du jour. Avant, l’étape attend. Si la nuit n’a pas pu calculer, elle attend aussi. Si le calcul a tourné et ne donne aucune prévision, l’appel et son bilan sont sautés. Une entrée tardive avant J60 peut encore donner lieu à cet appel.

Le suivi individuel couvre l’accueil et l’aide. Une proposition de réassort est une offre. Pour une offre, WhatsApp individuel exige un numéro d’envoi et la publication de la politique. En cas d’indisponibilité, vérifier l’e-mail puis le téléphone, dans le respect des refus. Pour le suivi, les verrous commerciaux ne s’appliquent pas. Un e-mail de plan ouvre un brouillon dans la messagerie. Un e-mail de promotion part directement par le service d’envoi, sans export d’adresses. WhatsApp reste manuel. Le serveur ajoute la consigne de refus au premier message individuel.

Pour une offre de prix, choisir un menu du site en ligne. Relire le tarif du menu au moment de valider. Les prix affichés dans les messages sont hors taxes (HT). Une mise en avant ne porte aucun prix et n’est pas possible pour un médicament. Si un produit relève du médicament (TVA de 2,1 %, de 10 % ou inconnue), rattacher la promotion à un menu du site. Le message se limite alors au tarif et à la disponibilité, son texte est imposé et son lien mène à la fiche du produit. Le pharmacien responsable atteste chaque message. Vérifier les produits manuellement, notamment les stupéfiants. Avant l’envoi, une modification du contenu rendu impose une nouvelle validation.

Si le prix ou le menu change pendant un envoi, arrêter l’envoi puis dupliquer le message. La copie vise de nouveau toute la liste. La limite de deux sollicitations sur sept jours écarte les pharmacies qui ont atteint ce plafond. Une pharmacie jointe une seule fois peut donc recevoir la copie. Vérifier les contacts déjà réalisés avant de relancer. Une série de visites ne s’arrête pas d’un geste.

Arrêter la liste après examen des exclusions, des contacts récents et du groupe de comparaison. Par défaut, une promotion ne sollicite pas une pharmacie déjà sollicitée deux fois sur sept jours, ni déjà visée par deux promotions sur trente jours. Les actions des plans comptent dans la limite des sept jours mais ne sont pas bloquées. Les pharmacies du groupe de comparaison ne reçoivent aucun message individuel (e-mail, WhatsApp, notification, appel), même avec l’audience « toutes ». Elles voient les communications collectives (menu du site, groupe WhatsApp, dépliant). Sans témoins, l’évolution avant et pendant reste indicative.

Dans la fiche de la promotion, choisir un planning type puis « Proposer un planning ». Le planning proposé ne retient que les canaux prêts et cochés dans la promotion (tous les canaux prêts du planning si aucun n’est coché) et ne place aucun message après la fin de la promotion. Il compte les messages déjà en place canal par canal : un second clic n’ajoute rien, même après un décalage. Une mise en avant, sans menu, ne reçoit pas de message « Menu du site ». Vérifier les dates des messages créés ou décalés à la main.

Une notification validée avant le jour prévu est programmée par le calcul de la nuit, pour l’heure choisie. Si elle est validée le jour même après ce calcul, un administrateur clique sur « Envoyer » depuis la fiche du message. Une notification dont la date est passée ne part jamais seule. Si le calcul n’a pas pu la programmer, la raison du refus s’affiche sur sa fiche. Marquer les actions manuelles après réalisation.

### Modèles

Le CRM compare les prévisions à une règle simple sur des mois plus récents que ceux utilisés pour l’apprentissage. Si le modèle ne fait pas mieux, le CRM utilise la règle.

Le calcul utilise les ventes passées pour estimer les chances de retour et de démarrage et repérer les écarts aux pharmacies semblables. Une prévision guide le choix des actions. Elle ne prouve pas leur effet. Dans Réglages › État du calcul, vérifier la date du dernier passage et les signalements. Le guide interne de revue de compte présente les écarts arrondis à l’euro pour les achats courants et le fond de rayon. Ces montants ne sont pas envoyés à la pharmacie.

## Mise en service

1. **Session principale.** Intégrer les lots, vérifier les zones, l’analyse statique, les tests CRM et le balayage de démonstration. Confirmer l’essai PostgreSQL, la recette privée, la compilation Vite et le poids du paquet. Inclure `netlify/functions/_crm-ml.js` dans la livraison.
2. **Configuration de production.** Préparer `CRM_OPPOSITION_SECRET` avec 48 caractères aléatoires dédiés. Vérifier la présence de `CRON_SECRET` et `URL`. Laisser `CRM_EMAIL_COMMERCIAL` absente.
3. **Directrice.** Exécuter tout `sql/crm-schema.sql` dans l’éditeur Supabase en journée, hors des plages de 04 h 25 à 04 h 50 et de 06 h 25 à 06 h 50, et loin du traitement du premier du mois vers 05 h, heure de Paris. En cas de `deadlock detected`, rejouer le script entier. Pour toute autre erreur, interrompre la mise en service et faire vérifier la cause. Le schéma reste compatible avec la version précédente.
4. **Session principale.** Obtenir l’accord explicite de la directrice dans la session de livraison avant de mettre le code en ligne. Si le code précède le schéma, le CRM conserve son fonctionnement antérieur et affiche « Script SQL non joué ».
5. **Administration.** Vérifier que `intelligence.etat` rend `schema: true`. Dans Réglages › État du calcul, lancer « Reprise de l’historique » ou attendre la nuit. Surveiller les treize fenêtres. Relancer depuis cet écran si nécessaire.
6. **Dès la première fenêtre.** Vérifier la région effective du magasin `crm-series` dans Netlify, rubrique Blobs, ou auprès de l’hébergeur. La configuration seule ne garantit pas la région. Si elle reste inconnue, suspendre la mise en service jusqu’à confirmation. Hors Union européenne, appliquer le retour arrière et demander à la directrice de décider entre accepter ce stockage en adaptant la politique et y renoncer.
7. **Le jour même.** Dans Réglages › Canaux, bloc « Oppositions par lien », vérifier que « Secret présent » est suivi de « Oui » et que l’écran indique « Essai du lien : réussi ». Ouvrir les écrans existants et comparer l’objectif mensuel avec celui d’avant la mise en ligne. Sur un aperçu Netlify, un envoi et « Recalculer » doivent indiquer « Indisponible sur un aperçu ».
8. **Territoire.** Dans Réglages › Objectifs et périmètre, vérifier que le territoire vaut « 14, 27, 28, 60, 75, 76, 78, 91, 92, 93, 94, 95 » : ce réglage commande les indicateurs et l’import de l’annuaire, alors que les plans, les scores et les promotions suivent la liste du code. Puis relancer les indicateurs et l’annuaire.
9. **Le lendemain.** Vérifier le passage de nuit `termine`, moins de 12 minutes, sans signalement, et relever la mémoire des premières nuits (signalée au-delà de 800 Mo). Contrôler les dates des listes, les trois aperçus et l’assistant de l’Accueil. En cas d’échec de nuit, vérifier le second essai à 06 h 30 puis l’alerte aux administrateurs. Si les ventes lues sont anormalement basses ou très différentes, les plans n’ajoutent et ne sortent aucune pharmacie. La troisième nuit de suite, la nouvelle situation devient la référence, et les plans reprennent la nuit suivante si elle se confirme.

## Ouverture progressive par la direction

S'ajouter d'abord dans Équipe avec le rôle Admin, puis régler sa capacité dans Répartition. Une personne sans capacité ne reçoit aucune pharmacie. Pour Reconquête, désigner un responsable actif, relire les textes et leur classement, vérifier les replis et choisir explicitement la part de témoins (0, 5, 10, 15 ou 20 %, jamais pour les pharmacies perdues). Démarrer après le premier calcul avec au moins une capacité positive et sans suspension générale. Contrôler les premières actions au passage suivant.

Au démarrage, toutes les pharmacies retenues par le calcul entrent ensemble, même si elles sont nombreuses. La capacité de chacun étale ensuite les actions. Le plan Développement exige un nombre maximal de pharmacies suivies (80 au départ). Les autres plans n’en ont pas tant qu’il n’est pas saisi. Une personne en lecture seule ne reçoit aucune action. Une inscrite depuis plus de 180 jours sans commande n’entre pas seule. Un administrateur la retrouve dans « À trier ».

Valider les quatre objectifs du mois. Essayer une première promotion sur le menu du site, le groupe WhatsApp et la notification. Ouvrir ensuite Lancement puis Développement en répétant la relecture et les choix pour chacun. Publier la politique avant toute promotion individuelle par WhatsApp.

Pour ouvrir l’e-mail commercial, vérifier les cinq lignes dans Canaux.

- La direction publie la politique, informe les pharmacies, saisit les deux dates et attend le délai prévu, initialement 15 jours après information.
- Le développeur active alors `CRM_EMAIL_COMMERCIAL=oui` en production.
- L’administration choisit l’adresse d’envoi et les sources autorisées, puis ouvre le canal une fois les prérequis réunis. Conserver par défaut les seuls contacts du CRM.
- Vérifier les secrets d’opposition et d’envoi (`RESEND_API_KEY`), la formule du prestataire et le volume prévu, initialement 200 par jour au plus.
- Compléter dans Canaux la raison sociale, l’adresse postale, la raison de la réception et le lien vers la politique de confidentialité (une adresse web complète). Vérifier ces quatre champs et la mention « Essai du lien : réussi » ; le pied et le lien personnel d’opposition sont ajoutés automatiquement à l’envoi, ils n’apparaissent pas dans l’aperçu.

Tant que le verrou est fermé, seuls la composition, l’aperçu et le nombre de destinataires sont disponibles pour les promotions par e-mail. Pour interrompre un seul envoi, un administrateur ouvre la fiche du message et choisit « Arrêter l’envoi ». Ce qui est parti reste parti. Pour interrompre tous les e-mails, fermer le canal. Le service revérifie le verrou toutes les 25 lignes.

## Retour arrière

1. Dans Réglages › État du calcul, utiliser **Tout suspendre** avant de changer de version. Vérifier l’annulation des notifications programmées par le CRM. Sans ce geste, elles peuvent partir après le retour.
2. Si un e-mail porteur d’un lien d’opposition est parti, conserver impérativement une version qui dessert `crm-opposition`. À défaut de version compatible, rester suspendu. Revenir à la version précédente compatible dans Netlify et laisser le schéma en place.
3. Dans l’ancien CRM, les actions ouvertes deviennent des activités ordinaires. Pour annuler les activités générées encore à faire, la directrice exécute dans l’éditeur SQL la transaction suivante.

```sql
begin;
select set_config('request.headers', '{"x-crm-acteur":"00000000-0000-4000-8000-000000000000","x-crm-email":"","x-crm-action":"plans.retour_arriere"}', true);
update public.crm_activites set statut = 'annule', updated_at = now(), version = version + 1
 where origine <> 'saisie' and statut = 'a_faire';
commit;
```

4. Si la direction refuse le stockage, supprimer le magasin `crm-series` dans Netlify après le retour arrière.
5. Pour revenir à la nouvelle version, la nuit réécrit les 60 derniers jours et répare un arrêt de moins de 55 jours. Dès 55 jours, ouvrir « Tout refaire » dans Réglages › État du calcul, saisir TOUT REFAIRE, puis confirmer. Utiliser ensuite « Reprendre ». Le calcul suivant rétablit les étapes des inscriptions encore actives.

## Entretien

- **Pause locale.** Mettre un plan en pause arrête les entrées et les nouvelles étapes. Les activités ouvertes restent terminables. Suspendre une seule inscription annule son activité ouverte et maintient l’observation. À la reprise, le calcul suivant recrée son étape si le plan est actif.
- **Secret d’opposition.** Copier le secret courant dans `CRM_OPPOSITION_SECRET_ANCIEN`, installer le nouveau puis redéployer. Garder l’ancien au moins 24 mois et aussi longtemps que des messages signés avec lui peuvent être ouverts. Les liens n’expirent pas. Une nouvelle rotation trop tôt invalide les plus anciens. Les refus enregistrés restent acquis.
- **Schéma.** Conserver un script unique rejouable. Avant de modifier les arguments ou le retour d’une fonction, prévoir `drop function if exists` pour l’ancienne signature.
- **Effacement.** Un administrateur doit archiver le compte dans l’onglet Informations puis utiliser « Effacer les communications » dans le bloc Sollicitations de la fiche avec la confirmation « EFFACER ». Envois, cibles et indications calculées disparaissent immédiatement. Vérifier le retrait des ventes des séries la nuit suivante. Les refus et le journal sont conservés. Une entrée dans `etat/effacements.json` empêche la réintroduction des ventes. En cas d’erreur confirmée, un développeur retire uniquement cette entrée du magasin, désarchive le compte puis relance la reprise complète.
