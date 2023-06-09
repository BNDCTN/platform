export class AsyncWorker {

    wait(key) {
        if (this[key]) {
            return Promise.resolve(this[key]);
        }
        if (!this[`${key}[Promise]`]) {
            this[`${key}[Promise]`] = new Promise((resolve) => {
                Object.defineProperty(this, key, {
                    set(value) {
                        resolve(value);
                    }
                });
            });
        }   
        return this[`${key}[Promise]`];
    }
    resolve(object) {
        let keys = Object.keys(object);
        this[keys[0]] = object[keys[0]];
    }

}