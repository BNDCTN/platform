import WildEmitter from "wildemitter";

const emitter = new WildEmitter() as IEventEmitter;

export default class EventEmitter implements IEventEmitter {
  static mixin(constructor: Function) {
    WildEmitter.mixin(constructor);
  }

  on(event: string, groupName: Function | string, fn?: Function) {
    emitter.on(event, groupName, fn);
  }

  once(event: string, groupName: Function | string, fn?: Function) {
    emitter.once(event, groupName, fn);
  }

  releaseGroup(groupName: string) {
    emitter.releaseGroup(groupName);
  }

  off(event: string, fn: Function) {
    emitter.once(event, fn);
  }

  emit<T>(event: string, payload: T) {
    emitter.emit(event, payload);
  }

  getWildcardCallbacks(eventName: string): Function[] {
    return emitter.getWildcardCallbacks(eventName);
  }
}

type ObjectFromList<T extends ReadonlyArray<string>, V = string> = {
  [K in (T extends ReadonlyArray<infer U> ? U : never)]: V
};

export const createEvents = (targetName: string, events: ReadonlyArray<string>) => {
  return events.reduce((result, event) => ({ ...result, [event]: `${targetName}:${event}` }), {});
};
