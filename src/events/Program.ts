import { createEvents } from "./EventEmitter";

export type UpdatePayload = {
  delta: number;
}

export const Events = createEvents('Program', [
  'Update'
] as const);

console.error(Events);