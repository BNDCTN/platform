declare var Stats: any;
declare module 'ammo.js';
declare module 'wildemitter';

declare interface IEventEmitter {
  on(event: string, groupName: string | Function, fn?: Function): void;
  once(event: string, groupName: string | Function, fn?: Function): void;
  releaseGroup(groupName: string): void;
  off(event: string, fn: Function): void;
  emit<T>(event: string, payload: T): void;
  getWildcardCallbacks(eventName: string): Function[];
}
