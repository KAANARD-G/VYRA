/**
 * Les constantes de « Relier mes appareils » (docs/SYNCHRO.md). Le serveur et les appareils lisent les
 * mêmes valeurs : on ne les copie nulle part ailleurs.
 */

const SECONDE = 1000;
const MINUTE = 60 * SECONDE;
const JOUR = 24 * 60 * MINUTE;

export const SYNCHRO = {
  /** Sel fixe de toutes les dérivations de clés. Le libellé `info` change à chaque usage. */
  sel: "vyra-synchro-v1",
  versionCopie: 1,
  /** Taille du secret permanent, en octets (256 bits). */
  octetsSecret: 32,
  /** Une liaison expire 2 minutes après sa création (heure du serveur). */
  dureeLiaisonMs: 2 * MINUTE,
  /** Au cinquième essai raté, la liaison est détruite. */
  essaisMax: 5,
  /** Taille maximale d'une copie chiffrée, en octets. */
  tailleCopieMax: 1024 * 1024,
  appareilsMax: 8,
  /** Un horodatage plus loin dans le futur que cela est ramené à cette limite. */
  avanceMaxMs: JOUR,
  /** On garde une suppression 180 jours, puis on l'oublie. */
  dureeTombeMs: 180 * JOUR,
  /** Un compte sans activité depuis 12 mois est supprimé. */
  inactiviteMaxMs: 365 * JOUR,
  /** Un compte gelé (après le retrait d'un appareil) est supprimé au bout de 30 jours. */
  gelMaxMs: 30 * JOUR,
  /** Appels par minute et par adresse IP. Deux appareils sur le même réseau partagent la même adresse. */
  appelsParMinute: 120,
  /** Région du stockage : Francfort. Passée à chaque appel, car Blobs prend sinon les États-Unis. */
  regionBlobs: "eu-central-1",
  /** Taille maximale du corps d'un appel, en octets. */
  corpsMax: 2 * 1024 * 1024,
  /** Longueur du code de liaison, sans la clé de contrôle. */
  octetsIdLiaison: 5,
  octetsJetonLiaison: 5,
  octetsIdCompte: 16,
  octetsJeton: 32,
  octetsIv: 12,
  /** Nombre de chiffres du code de vérification. */
  chiffresVerification: 6,
} as const;
