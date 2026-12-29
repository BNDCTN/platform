import { Part, ball, box } from "@/core/lowpoly/lowPoly";
import { BLANKET, LINEN } from "./furniture";

/**
 * Someone resting in a bed, in the bed's own frame: head toward -z on the
 * pillow, the mattress top at 0.52 m. Drawn over a made bed, so the blanket
 * here is the bed's blanket lifted over a body. Asleep and nothing more: no
 * mask, no tubes, nothing that could show a shortage on a person.
 */
interface PatientLook {
  skin: number;
  hair: number;
  gown: number;
  hasLongHair?: boolean;
}

const LOOKS: readonly PatientLook[] = [
  { skin: 0xe8b894, hair: 0x6b4a2e, gown: 0xdde8f1 },
  { skin: 0xc98f6b, hair: 0x2b2118, gown: 0xe9e0f1, hasLongHair: true },
  { skin: 0xf1c9a8, hair: 0x8a8f96, gown: 0xf0e8d8 },
  { skin: 0x8d5a3c, hair: 0x2b2118, gown: 0xdde8f1 },
  { skin: 0xe8b894, hair: 0xb9773a, gown: 0xf0e8d8, hasLongHair: true },
];

function patient(look: PatientLook): Part[] {
  return [
    { shape: ball(0.14), at: [0, 0.7, -0.7], color: look.skin },
    { shape: box(0.27, 0.13, 0.09), at: [0, 0.69, -0.84], color: look.hair },
    ...(look.hasLongHair ? longHairOnThePillow(look.hair) : []),

    { shape: box(0.46, 0.11, 0.28), at: [0, 0.6, -0.42], color: look.gown },
    { shape: box(0.1, 0.09, 0.22), at: [0.3, 0.61, -0.34], color: look.gown, mirrored: true },
    { shape: box(0.085, 0.07, 0.34), at: [0.31, 0.6, -0.08], color: look.skin, mirrored: true },

    { shape: box(0.88, 0.035, 0.12), at: [0, 0.59, -0.25], color: LINEN },
    { shape: box(0.48, 0.12, 0.92), at: [0, 0.63, 0.2], color: BLANKET },
    { shape: box(0.3, 0.16, 0.13), at: [0, 0.65, 0.6], color: BLANKET },
  ];
}

const longHairOnThePillow = (color: number): Part[] => [
  { shape: box(0.07, 0.05, 0.26), at: [0.17, 0.65, -0.7], color, mirrored: true },
];

export const PATIENT_LOOKS: ReadonlyArray<readonly Part[]> = LOOKS.map(patient);
