# Relier mes appareils : protocole et choix

Ce document décrit la synchronisation facultative entre appareils. Il sert de référence pour le code
(`src/synchro/`, `src/serveur-synchro/`, `netlify/functions/`) et pour la personne qui relira la sécurité.
Tout ce qui est marqué **À relire** doit être vu par quelqu'un qui connaît la cryptographie.

## But et règles

- Voir la même semaine sur son ordinateur et son téléphone, **sans compte** : ni e-mail, ni nom, ni mot de passe.
- **Facultatif.** Sans cette option, rien n'est envoyé et l'application marche comme avant.
- Le serveur ne reçoit que des données chiffrées. Il ne reçoit jamais le secret.
- Rien n'est inventé : Web Crypto du navigateur (HKDF, AES-GCM, ECDH P-256, SHA-256), aucune bibliothèque de chiffrement.
- Cette fonction remplace la règle « synchronisation hors périmètre » du brief et adapte la règle 1 de `CLAUDE.md`.

## Ce que voit le serveur, et ce qu'il ne voit pas

| Il voit | Il ne voit pas |
|---|---|
| un identifiant de copie (dérivé du secret, sans rapport avec la personne) | le secret |
| la taille et la date de chaque copie chiffrée | le contenu : cours, sports, séances, prénom, noms d'appareils |
| le nombre de copies (un par appareil) | quel appareil est un téléphone ou un ordinateur |
| l'adresse IP de l'appel (comme tout serveur web) | un e-mail, un nom, un mot de passe |
| un jeton de preuve (voir plus bas) | la clé de chiffrement |

Le serveur ne tient aucun journal volontaire. Un appel ne contient jamais de donnée lisible.

## Le secret et les clés

- **Secret** : 32 octets tirés par `crypto.getRandomValues` (256 bits, plus que les 128 demandés). Il reste sur l'appareil
  (même zone de stockage que le profil) et dans le **code de secours** que la personne peut afficher.
- Trois valeurs sont dérivées du secret avec **HKDF-SHA-256** (sel fixe `vyra-synchro-v1`, un libellé `info` différent par usage) :
  - `idCompte` (16 octets) : le nom de la copie sur le serveur ;
  - `jeton` (32 octets) : la preuve envoyée avec chaque appel ;
  - `cleChiffrement` : une clé AES-GCM de 256 bits, qui ne sort jamais de l'appareil.
- Le serveur garde seulement `SHA-256(jeton)`. Un appel de lecture, d'écriture ou de suppression envoie `jeton` ;
  le serveur compare son empreinte à celle qu'il a gardée.
- **À relire** : le jeton est un secret porteur. Un serveur malveillant qui le reçoit pourrait lire ou supprimer la copie
  chiffrée, mais pas la déchiffrer. Une preuve par signature aurait été plus forte, mais Web Crypto ne sait pas dériver
  une paire de clés signantes d'un secret. On accepte ce compromis et on le dit.

## Les données et leur chiffrement

- Chaque appareil écrit **sa propre copie** chiffrée (clé `appareils/<idAppareil>`). Il ne réécrit jamais celle d'un autre.
- Chiffrement : **AES-256-GCM**, 12 octets d'IV tirés au hasard à chaque écriture, données authentifiées
  `idCompte|idAppareil|version` : une copie ne peut être ni déplacée vers un autre appareil ni vers un autre compte.
- Une copie contient, en JSON avant chiffrement : la fiche de l'appareil (nom, date d'ajout, clé publique ECDH de
  l'appareil) et les **éléments** de la personne.
- **Éléments synchronisés** : prénom, cours et examens, sports, séances, réglages de placement, vacances, semaines
  allégées, dernier bilan vu. **Jamais synchronisés** : le thème (propre à chaque écran), la date de dernière sauvegarde,
  la date de dernière mise à jour de l'horaire, et un éventuel lien de calendrier (c'est un secret : chaque appareil garde le sien).
- Taille maximale d'une copie chiffrée : 1 Mo. Huit appareils au plus.

## Fusion, élément par élément

- Chaque élément a une clé stable (`evenement:<id>`, `sport:<id>`, `seance:<id>`, `reglages`, `prenom`…), une valeur,
  un horodatage et un drapeau « supprimé » (une **pierre tombale** : la suppression est conservée).
- Horodatage : **horloge logique hybride**. `t = max(heure de l'appareil, plus grand t vu + 1)`. Un appareil dont l'horloge
  est en retard ne perd donc jamais une modification faite après avoir lu celle d'un autre.
- Règle : la plus récente gagne. À égalité, l'identifiant d'appareil le plus grand l'emporte. Une suppression plus récente
  qu'une modification gagne ; une modification plus récente qu'une suppression l'annule.
- La fusion se fait sur l'appareil. Elle est commutative et idempotente : l'ordre dans lequel on lit les copies ne change rien.
- Un horodatage plus de 24 heures dans le futur de l'heure locale est ramené à cette limite avant d'être comparé.
- **Limite connue** : tant que l'horloge d'un appareil est fausse de plus de 24 heures **en avance**, ses modifications
  l'emportent, et les autres appareils réécrivent leur copie à chaque tour. Rien n'est abîmé. Une fois l'heure corrigée,
  l'appareil ramène ses propres horodatages à 24 heures dans le futur dès son tour suivant, et tout redevient normal.

## Relier un appareil (le QR code et le code à recopier)

Deux appareils : **E** déjà relié (il affiche le code), **N** nouveau (il le scanne ou le saisit).

1. E tire un `idLiaison` (40 bits), un `jetonLiaison` (40 bits) et un `jetonProprietaire` (256 bits), puis crée la liaison
   sur le serveur avec `idLiaison` et les empreintes SHA-256 des deux jetons.
2. E affiche le **code de liaison** : 16 caractères (`idLiaison` + `jetonLiaison`, alphabet Crockford sans I, L, O, U) et
   2 caractères de contrôle, en QR code et en texte à recopier. Le QR code contient un **lien** `…/app/#/relier/CODE` : le téléphone le lit avec son appareil photo, et le code reste dans la partie après `#`, que le navigateur n'envoie à personne. L'application la retire de la barre d'adresse à l'ouverture. L'application ne lit pas le QR code elle-même (pas de caméra : `Permissions-Policy: camera=()`). **Il ne contient jamais le secret.** Les caractères de
   contrôle attrapent les fautes de frappe avant tout envoi : une faute ne compte pas parmi les cinq essais.
3. N saisit le code, ou l'ouvre par le lien du QR code. Si N contient déjà des données, il explique que les deux appareils partageront la même
   semaine et demande confirmation. N tire une paire ECDH P-256 jetable et un nonce de 16 octets, puis envoie son
   **engagement** : `SHA-256(idLiaison, cléPubliqueN, nonce)`. C'est cet envoi qui « utilise » le code : il ne sert qu'une fois.
4. Le serveur compte les jetons faux. **Au cinquième, la liaison est détruite.** Le code expire **2 minutes** après sa création ;
   une fois utilisé, la liaison garde 2 minutes de plus pour comparer les codes (heure du serveur).
5. E voit qu'un appareil veut se relier. E tire sa paire ECDH jetable et dépose sa **clé publique**. Elle n'est déposée
   qu'*après* l'engagement de N.
6. N lit la clé de E, puis **révèle** sa clé publique et son nonce. E vérifie que cela correspond à l'engagement.
7. E et N calculent le même **code de vérification à 6 chiffres** : `SHA-256(idLiaison, cléPubliqueE, cléPubliqueN, nonce)`,
   les 4 premiers octets en entier, modulo 1 000 000. Si un tiers (serveur compris) a remplacé une clé, les deux codes diffèrent.
8. E demande : « Relier cet appareil ? Vérifie que le code est le même. » **Relier** ou **Refuser**.
9. Après **Relier** seulement : E calcule `ECDH(privéE, publiqueN)`, dérive une clé AES-GCM par HKDF (sel : `idLiaison`),
   chiffre `{secret, …}` et dépose l'enveloppe. N la récupère, la déchiffre, enregistre le secret, crée sa copie.
   Le serveur supprime la liaison dès que N a retiré l'enveloppe.
10. Le nouvel appareil est signalé sur les autres : « Un nouvel appareil a été relié : … ».

Si E annule l'écran ou demande un nouveau code, `DELETE liaison/{id}` (avec le jeton du propriétaire) détruit l'ancien code tout de suite. Le code est aussi caché quand l'application passe en arrière-plan ; il n'est ni enregistré ni écrit dans un journal.

**Pourquoi l'engagement.** Sans lui, un serveur malhonnête verrait les deux clés, puis essaierait des milliers de paires de
fausses clés jusqu'à ce que les deux codes à 6 chiffres soient égaux : un million de combinaisons, quelques secondes de calcul.
Avec lui, N s'est déjà lié à sa clé quand E dévoile la sienne, et N ne dévoile sa clé qu'après avoir reçu celle de E : le serveur
ne peut plus rien choisir en connaissant le code final, il a **une chance sur un million** par liaison, et la personne qui
voit deux codes différents refuse.

**À relire** : l'authentification repose sur la comparaison humaine des 6 chiffres (20 bits). Un attaquant qui lirait le code
de liaison avant N (photo du QR) peut s'y présenter le premier : N reçoit « code déjà utilisé » et la personne, qui n'a pas de
code à comparer côté intrus, refuse. L'avertissement affiché : « Ne scanne que le code affiché sur ton propre appareil. »

## Retirer un appareil (rotation du secret)

Retirer X depuis A :

1. A tire un nouveau secret S′ et en dérive un nouvel identifiant, un nouveau jeton, une nouvelle clé.
2. A crée la nouvelle copie (sans X) et y écrit la sienne.
3. Pour chaque appareil restant Y, A chiffre S′ avec `ECDH(privéA, publiqueY)` et dépose une **enveloppe** dans l'ancien
   compte. A **gèle** l'ancien compte en indiquant l'empreinte du nouveau jeton. Un compte gelé n'accepte plus d'écriture
   avec l'ancien jeton ; seules la lecture des enveloppes et la suppression avec le **nouveau** jeton sont permises.
4. Chaque appareil restant lit son enveloppe, adopte S′ et efface son ancien lien. Le dernier supprime l'ancien compte.
   Un compte gelé est supprimé de toute façon après 30 jours.
5. X, qui ne connaît que S, ne peut plus ni lire ni écrire la nouvelle copie, et ne peut pas détruire les enveloppes.

La personne est prévenue : **retirer un appareil n'efface pas ce qu'il contient déjà.**
**À relire** : tant que A n'a pas gelé l'ancien compte, X (qui connaît S) pourrait agir le premier. On ne peut pas l'empêcher.

## Code de secours

- C'est le secret, écrit en base 32 (alphabet Crockford) avec 4 octets de contrôle, par groupes de 5 caractères.
- Il **donne accès à tout**. Il n'est affiché que sur demande, avec cette explication.
- Si tous les appareils **et** ce code sont perdus, **personne** ne peut récupérer la copie en ligne : elle est illisible.

## Ordinateur partagé

Option par appareil. Le secret et les données restent dans le stockage de **la session** du navigateur : ils s'effacent
quand on ferme l'onglet. Un bouton **Quitter et effacer** efface tout de suite, copie en ligne exceptée.

## Le serveur

- **Netlify Functions** (une fonction, routée sous `/api/synchro/`) et **Netlify Blobs**.
- Vérifié dans la documentation de Netlify (18 décembre 2026) :
  - un magasin Blobs de site accepte la région `eu-central-1` (Francfort) ; sans option, il va en `us-east-2`. On passe
    la région **à chaque appel**, lecture, écriture et suppression comprises ;
  - la cohérence est « à terme » par défaut ; `consistency: "strong"` donne une lecture à jour tout de suite. On l'utilise
    partout ;
  - en cas d'écritures simultanées sur une clé, la dernière gagne : c'est pourquoi chaque appareil écrit sa clé ;
  - un magasin de site est **partagé entre la production et les aperçus** : pour les séparer, un aperçu écrit dans un
    magasin lié au déploiement (`getDeployStore`), supprimé avec lui ;
  - limites : clé de 600 octets, métadonnées de 2 Ko, objet de 5 Go ;
  - fonctions : 60 s en synchrone, 30 s en planifiée, corps de 6 Mo, 1 024 Mo de mémoire, région par défaut `cmh` (États-Unis).
    Les fonctions ne voient que du chiffré, donc leur région compte peu ;
  - la limitation d'appels existe (`config.rateLimit`, fonction de base disponible sur tous les plans).
- **Pas trouvé** : le prix et les quotas gratuits de Blobs. Le calcul des fonctions coûte 10 crédits par Go-heure ; un appel
  de 100 ms ferait environ 0,0003 crédit (estimation). **La fonction se coupe par configuration** (voir plus bas).
- Limites côté serveur : 1 Mo par copie (2 Mo par appel), 8 appareils par compte, **120 appels par minute et par adresse IP**
  (deux appareils chez soi partagent la même adresse, et chacun vérifie la liaison toutes les 3 secondes pendant 4 minutes au plus).
  Cette limite est celle de Netlify (`config.rateLimit`) : je ne peux la tester qu'en ligne.
- **Écritures sans écrasement** : le coffre accepte « écrire seulement si la clé n'existe pas » et « seulement si la version n'a pas changé »
  (`onlyIfNew`, `onlyIfMatch` de Blobs). Le serveur s'en sert pour qu'une liaison ne serve qu'une fois et pour compter les essais ratés,
  même quand deux appels arrivent en même temps.
- **Où est quoi** : la logique est dans `src/serveur-synchro/` (testée sans Netlify, avec un coffre en mémoire et un faux Blobs) ;
  `netlify/functions/synchro.mts` et `synchro-nettoyage.mts` ne font que brancher Blobs. **Le vrai Blobs, la limite d'appels et la
  tâche planifiée ne se testent qu'en ligne, sur un aperçu.**
- **Nettoyage** : une fonction planifiée (chaque jour, production seulement, 30 s au plus) supprime les copies sans
  activité depuis **12 mois**, les liaisons expirées et les comptes gelés depuis plus de 30 jours.
  La règle est annoncée sur la page Confidentialité et dans Profil.
- **Désactivable** : la variable d'environnement `VYRA_SYNCHRO` à `non`, réglée dans l'interface Netlify (Project configuration,
  Environment variables), retire l'option de l'application à la construction et fait répondre 503 à la fonction. Un clone du
  projet hébergé ailleurs, sans fonction, voit l'option disparaître : l'appel ne trouve rien et l'application marche comme avant.
  Je n'ai pas vérifié si une variable écrite dans `netlify.toml` atteint la fonction à l'exécution : on la règle dans l'interface.

## Interface commune

`src/synchro/synchro.ts` définit l'interface `Synchro` (état, relier, retirer, synchroniser maintenant, supprimer). Le
serveur Netlify en est une réalisation. Une réalisation iCloud pour l'application iPhone pourra la remplacer sans toucher aux écrans.

## Tests prévus

Deux appareils hors ligne modifient la même séance · un supprime, l'autre modifie · réseau coupé pendant l'envoi ·
horloge décalée · code expiré, utilisé deux fois, faux, cinq essais ratés · liaison refusée · codes de vérification
différents · appareil retiré qui tente de lire ou d'écrire · aucune donnée lisible sur le réseau.

## Ce qui reste à faire relire

1. Le jeton porteur (preuve) et ses limites.
2. Le code de vérification à 6 chiffres et le nombre d'essais.
3. La rotation et la fenêtre où un appareil malveillant agirait le premier.
4. L'usage des données authentifiées d'AES-GCM et la gestion des IV.
5. Le stockage du secret dans le navigateur (pas de protection contre quelqu'un qui tient l'appareil déverrouillé).

## Notes de réalisation (écrites après les tests)

- **Une modification est datée à l'instant où elle est faite**, pas à la synchronisation (le moteur écoute le magasin). Sans cela, une
  modification ancienne pouvait gagner sur une plus récente faite sur un autre appareil.
- Un code **404** n'est pris pour « copie supprimée » que si la réponse dit `introuvable`. Une autre réponse 404 est une erreur de réseau.
- **Retirer le seul autre appareil** : il ne reste personne à qui laisser une enveloppe, donc l'ancien compte est supprimé tout de suite.
  L'appareil retiré lit « La copie en ligne a été supprimée » à sa prochaine mise à jour. À partir de trois appareils, le compte gelé
  reste jusqu'à ce que chacun ait lu son enveloppe (30 jours au plus), et l'appareil retiré lit « Cet appareil a été retiré ».
- Un appareil resté hors ligne plus de 30 jours après un retrait peut ne plus retrouver sa place : il doit se relier à nouveau
  ou utiliser le code de secours.
- Ouvrir l'écran Profil lance une mise à jour, pour que la liste des appareils soit à jour.
- **Testé dans un navigateur** (`e2e/relier.spec.ts`) avec le vrai code du serveur et un coffre en mémoire : liaison à deux et à trois
  appareils, mêmes six chiffres, refus, suppression qui arrive, retrait, réseau coupé puis rétabli, aucune donnée lisible sur le réseau.
  **Pas testé** : Netlify Blobs réel, deux vrais appareils, un vrai QR code lu par un téléphone.
