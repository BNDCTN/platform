/** The world is SI - meters, kilograms, newtons, seconds - which is what Ammo's defaults assume. */
export const EARTH_GRAVITY_MPS2 = 9.81;

export const toKilometersPerHour = (metersPerSecond: number): number => metersPerSecond * 3.6;
