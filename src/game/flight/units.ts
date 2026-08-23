/**
 * The world is metric: one world unit is one metre, mass is kilograms, force is
 * newtons and time is seconds. Ammo is built for exactly this convention, so
 * its defaults apply as written and every number here can be checked against
 * reality without conversion.
 */
export const EARTH_GRAVITY_MPS2 = 9.81;

export const toKilometresPerHour = (metresPerSecond: number): number => metresPerSecond * 3.6;
