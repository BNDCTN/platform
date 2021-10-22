import {g} from './consts';

export function loadHTMLTemplate(path: string) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest(); 
        xhr.onreadystatechange = () => {
            if (xhr.readyState === 4) {     
                const fragment = new DOMParser().parseFromString(xhr.responseText, 'text/html');
                const template = fragment.querySelector('template');
                resolve(template);
            }   
        };
        xhr.onerror = reject; 
        xhr.open('GET', path);
        xhr.send();
    });
}

export function using(src: TemplateStringsArray, ...params: any[]) {
    const script = document.createElement('script');
    script.src = src.raw.reduce((acc, item, i) => acc += item + (params[i] || ''), '');
    document.head.appendChild(script);
}

export function detectCollisionCubes(object1: any, object2: any) {
    object1.geometry.computeBoundingBox(); //not needed if its already calculated
    object2.geometry.computeBoundingBox();
    object1.updateMatrixWorld();
    object2.updateMatrixWorld();
    
    var box1 = object1.geometry.boundingBox.clone();
    box1.applyMatrix4(object1.matrixWorld);
  
    var box2 = object2.geometry.boundingBox.clone();
    box2.applyMatrix4(object2.matrixWorld);
  
    return box1.intersectsBox(box2);
}

export function vFreeFall(h: number, y: number = 0) {
    return Math.sqrt(2 * g * (h - y));
}

export function bodyElevationForSomeTime(uStart: number, uEnd: number, t: number) {
    return ((uStart + uEnd) / 2) * t;   // h 
}

export function bodyElevationForTimeWithGravity(uStart: number, t: number) {
    return uStart * t - ((g * (t * t)) / 2);    // h
}

export function bodySpeedAfterTimeWithGravity(startU: number, t: number) {
    return startU - g * t;
}