import {
  BarbellIcon,
  BookOpenIcon,
  CalendarBlankIcon,
  CaretLeftIcon,
  CaretRightIcon,
  ChartLineIcon,
  ExamIcon,
  PersonSimpleBikeIcon,
  PersonSimpleHikeIcon,
  PersonSimpleRunIcon,
  PersonSimpleSwimIcon,
  PersonSimpleTaiChiIcon,
  TimerIcon,
  UserIcon,
  type Icon as IconePhosphor,
} from "@phosphor-icons/react";

/**
 * Icônes de la charte (page 15) : trait régulier, une seule famille (Phosphor, licence MIT).
 * Chaque nom ci-dessous dit ce que l'icône représente dans l'application, pas son nom d'origine.
 */
const ICONES = {
  semaine: CalendarBlankIcon,
  semestre: ChartLineIcon,
  profil: UserIcon,
  duree: TimerIcon,
  precedent: CaretLeftIcon,
  suivant: CaretRightIcon,
  cours: BookOpenIcon,
  examen: ExamIcon,
  course: PersonSimpleRunIcon,
  muscu: BarbellIcon,
  natation: PersonSimpleSwimIcon,
  velo: PersonSimpleBikeIcon,
  yoga: PersonSimpleTaiChiIcon,
  marche: PersonSimpleHikeIcon,
} as const satisfies Record<string, IconePhosphor>;

export type NomIcone = keyof typeof ICONES;
export const NOMS_ICONES = Object.keys(ICONES) as NomIcone[];

export type TailleIcone = "liste" | "bouton" | "ligneDouble";

interface Props {
  nom: NomIcone;
  taille?: TailleIcone;
  /** Si l'icône est seule, elle a besoin d'un nom pour les lecteurs d'écran. Sinon elle est décorative. */
  titre?: string;
}

const CLASSES_TAILLE: Record<TailleIcone, string> = {
  liste: "icone-liste",
  bouton: "icone-bouton",
  ligneDouble: "icone-ligne-double",
};

export function Icone({ nom, taille = "liste", titre }: Props) {
  const Dessin = ICONES[nom];
  const accessible = titre === undefined ? { "aria-hidden": true } : { role: "img", "aria-label": titre };
  return (
    <span className={`icone ${CLASSES_TAILLE[taille]}`} {...accessible}>
      <Dessin size="100%" weight="regular" aria-hidden="true" focusable="false" />
    </span>
  );
}
