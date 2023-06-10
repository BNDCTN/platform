"use strict";
use('./js/built/test1.js');
use('./js/built/test2.js');
function use(src) {
    var script = document.createElement('script');
    script.src = src;
    document.head.appendChild(script);
}
