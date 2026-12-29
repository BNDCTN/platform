import type { Part } from "@/core/lowpoly/lowPoly";
import { ROBOT } from "./robot";
import { DUCK } from "./duck";
import { CACTUS } from "./cactus";
import { PIG } from "./pig";

/** Dealt out in this order across the target grid. */
export const CRITTERS: readonly (readonly Part[])[] = [ROBOT, DUCK, CACTUS, PIG];
