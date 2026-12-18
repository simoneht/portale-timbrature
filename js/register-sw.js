const registerScriptUrl = document.currentScript.src;

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const appBase = window.AppBase || new URL("../", registerScriptUrl);
    navigator.serviceWorker.register(new URL("sw.js", appBase)).catch(() => {});
  });
}
