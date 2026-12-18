# Sécurité

VYRA garde les horaires sur l'appareil de chaque personne. Un horaire dit où quelqu'un se trouve et
quand, et une partie des utilisateurs sont mineurs : on prend les failles au sérieux.

## Signaler une faille

**Ne la publie pas dans un ticket ou une demande de fusion.**

Utilise le signalement privé de GitHub : onglet « Security » du dépôt, puis « Report a
vulnerability ». Le message n'est vu que par les responsables du projet.

Dis ce que tu as trouvé, comment le reproduire et ce que cela permet de faire. N'envoie pas de vrai
horaire ni de vrai lien de calendrier.

Ce projet est maintenu par une seule personne, sur son temps libre : il n'y a pas de délai garanti.
La réponse viendra aussi vite que possible.

## Ce qui nous intéresse en priorité

- Une donnée personnelle qui quitterait l'appareil (horaire, lien de calendrier).
- Un lien de calendrier qui apparaîtrait dans un journal, une adresse, une erreur ou un export.
- Un texte importé (horaire, fichier `.vyra.json`) qui serait interprété comme du code.
- Le relais de calendrier (à venir) utilisé pour atteindre une adresse interne.

## Garantie

Le logiciel est fourni sans garantie (voir `LICENSE`).
