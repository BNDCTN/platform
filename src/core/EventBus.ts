export type EventMap = Record<string, unknown>;

type Handler<T> = (payload: T) => void;

export default class EventBus<E extends EventMap> {
  private readonly handlers = new Map<keyof E, Set<Handler<never>>>();

  public on<K extends keyof E>(event: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => this.off(event, handler);
  }

  public off<K extends keyof E>(event: K, handler: Handler<E[K]>): void {
    this.handlers.get(event)?.delete(handler as Handler<never>);
  }

  public emit<K extends keyof E>(event: K, payload: E[K]): void {
    this.handlers.get(event)?.forEach((handler) => (handler as Handler<E[K]>)(payload));
  }

  public clear(): void {
    this.handlers.clear();
  }
}
