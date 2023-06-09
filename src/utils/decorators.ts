
export function singleton<T extends { new(...args:any[]):{} }>(constructor:T) {
    const _constructor = constructor;
    constructor = function(this: any, ...args: any[]) {
        if ((constructor as any)._instance) {
            return (constructor as any)._instance;
        }
        _constructor.apply(this, args);
        (constructor as any)._instance = this;
    } as any;
    (constructor as any)._instance = null;
    constructor.prototype = _constructor.prototype;
    return constructor;
}
