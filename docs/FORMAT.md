# Format d'export `.vyra.json`

« Exporter mon profil » crée un fichier texte (JSON) avec l'extension `.vyra.json`. « Importer »
le lit sur un autre appareil. Rien n'est envoyé nulle part : le fichier est créé et lu dans le
navigateur.

Le fichier contient ton horaire, tes sports et tes séances. Garde-le pour toi.

## Structure

```json
{
  "format": "vyra-profil",
  "version": 1,
  "exporteLe": "2027-03-01T08:00:00.000Z",
  "profil": {
    "version": 1,
    "prenom": null,
    "theme": "systeme",
    "evenements": [],
    "sports": [],
    "seances": [],
    "reglages": {},
    "vacances": [],
    "derniereSauvegarde": null,
    "horaireMisAJourLe": null
  }
}
```

- `format` : doit valoir `vyra-profil` (réglable dans `src/personnaliser.ts` pour une copie).
- `version` : numéro de version du format. Aujourd'hui `1`.
- `exporteLe` : information seulement, jamais lue à l'import.
- `profil.version` : version des données. C'est elle que l'import contrôle.

### `evenements`

| Champ | Type | Sens |
|---|---|---|
| `id` | texte | identifiant unique dans le profil |
| `type` | `cours`, `examen`, `travail`, `perso` | |
| `titre` | texte (120 caractères au plus) | affiché comme du texte, jamais comme du HTML |
| `repetition` | `hebdomadaire` ou `aucune` | |
| `jourIndex` | entier 0 à 6 | 0 pour lundi. Utilisé si `hebdomadaire` |
| `date` | `AAAA-MM-JJ` ou `null` | utilisée si `aucune` |
| `debutMinute`, `finMinute` | entiers 0 à 1440 | heure locale, minutes depuis minuit. La fin vient après le début |
| `depuis`, `jusquau` | date ou `null` | limites de la répétition |
| `exceptions` | liste de dates | jours où l'événement répété n'a pas lieu |
| `source` | `saisie`, `ics`, `exemple` | |
| `idOrigine` | texte ou `null` | identifiant dans le calendrier d'origine |

Les heures sont en heure locale (fuseau `Europe/Zurich`) : un cours à 08:15 reste à 08:15 après
le changement d'heure.

### `sports`

`id`, `nom`, `dureeMinutes` (5 à 600), `fois` (0 à 14), `momentsPreferes` et `momentsInterdits`
(parmi `matin`, `midi`, `apres-midi`, `soir`), `trajetEtDoucheMinutes` (facultatif, 0 à 240).

### `seances`

`id`, `sportId`, `numero`, `jour`, `debutMinute`, `finMinute` (trajet et douche compris), `etat`
(`proposee`, `acceptee`, `faite`, `sautee`), `deplaceDepuis` (`null` ou `{ jour, debutMinute }`),
`secours` (facultatif, `true` pour une séance de secours de 20 minutes : absent sinon, le format reste en version 1).

### `reglages`, `vacances`

`reglages` peut contenir `trajetEtDoucheMinutes`, `fenetreSemaine`, `fenetreWeekEnd`
(`{ debut, fin }` en minutes), `pauseDeMidi` (`{ debut, fin, libreMinutes }`) et
`revisionParExamenMinutes`. Un champ absent prend la valeur par défaut du placement.
`vacances` est une liste de `{ debut, fin }` (dates).

### `allegements`, `bilanVuLe` (facultatifs)

`allegements` est une liste de `{ lundi, minimum }` : les semaines que la personne a allégées (mode
examens). `lundi` est la date du lundi, `minimum` le nombre de séances gardées, de 0 à 3. `bilanVuLe`
est la date du dernier dimanche dont la personne a vu le bilan. Absents, rien n'est allégé et aucun
bilan n'est vu : le format reste en version 1.

## Ce que l'import vérifie

Un fichier peut venir d'un inconnu. L'import :

1. refuse un fichier de plus de 2 Mo ;
2. refuse ce qui n'est pas du JSON, ou qui n'a pas `format` égal à `vyra-profil` ;
3. refuse un fichier d'une version plus récente que celle de l'application ;
4. vérifie chaque champ (type, bornes, dates qui existent) et refuse le fichier au premier défaut ;
5. ne garde que les champs connus et coupe les textes trop longs ;
6. montre ce qui va changer, garde une copie du profil actuel, puis remplace seulement après un clic.

Limites : 5 000 événements, 50 sports, 5 000 séances, 100 périodes de vacances, 200 semaines allégées.

## Versions

Un ancien fichier doit toujours s'ouvrir dans une version plus récente. Pour changer le format :

1. monte `VERSION_FORMAT` dans `src/donnees/types.ts` ;
2. écris la migration de l'ancienne version dans `verifierDonnees` (`src/donnees/valider.ts`) ;
3. ajoute un test avec un fichier de l'ancienne version ;
4. note le changement ici et dans `docs/DECISIONS.md`.

| Version | Changement |
|---|---|
| 1 | Première version (étape 4). |
