export function loadHTMLTemplate(path) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onreadystatechange = () => {
      if (xhr.readyState === 4) {
        const fragment = new DOMParser().parseFromString(
          xhr.responseText,
          "text/html"
        );
        const template = fragment.querySelector("template");
        resolve(template);
      }
    };
    xhr.onerror = reject;
    xhr.open("GET", path);
    xhr.send();
  });
}
