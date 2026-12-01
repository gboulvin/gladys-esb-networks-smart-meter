# ESB Networks smart meter

Courbe de charge 30 min des compteurs intelligents irlandais ESB Networks.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **ESB Networks smart meter** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Irlande uniquement, accès cloud. Ouvrez l'onglet **Configuration** et renseignez :

- le **MPRN** : le numéro de point de comptage à 11 chiffres imprimé sur votre facture ;
- l'**e-mail** et le **mot de passe** de votre [compte ESB Networks](https://myaccount.esbnetworks.ie), où votre compteur intelligent est rattaché ;
- l'**intervalle de rafraîchissement** (6 heures par défaut : ESB publie les relevés avec du retard) ;
- facultatif : un **seuil de forte consommation** en kWh par demi-heure (0 = désactivé).

**Tester la connexion** vérifie le compte. Le mot de passe est conservé par Gladys et n'est jamais écrit dans les journaux.

## Utilisation

L'intégration crée un appareil pour votre compteur, avec deux fonctionnalités : la consommation de chaque tranche de 30 minutes (kWh) et la consommation quotidienne (kWh). Les relevés sont publiés avec leur vraie date : les graphiques d'historique restent justes même si ESB les livre en retard. Ajoutez l'appareil à vos tableaux de bord et vues énergie.

## Scènes et tableaux de bord

- **Déclencheurs** : _Nouveaux relevés du compteur_ (variables : nombre de relevés, énergie, heure du dernier) et _Forte consommation_ (une demi-heure au-dessus de votre seuil).
- **Action** : _Rafraîchir les relevés du compteur_ (sorties : nouveaux relevés, dernière demi-heure, total du jour). Elle ne déclenche aucun déclencheur.
- **Widget** _Compteur intelligent_ : dernière demi-heure, total du jour, état de la synchro et bouton de rafraîchissement.

## Aide

ESB Networks n'a pas d'API publique : l'intégration se connecte à votre compte client comme un navigateur et télécharge votre fichier demi-horaire. Si ESB modifie son portail, la connexion peut échouer jusqu'à la mise à jour de l'intégration. Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-esb-networks-smart-meter/issues).
