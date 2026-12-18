window.AppBase = new URL("../", document.currentScript.src);
window.appUrl = (path = "") => new URL(path.replace(/^\/+/, ""), window.AppBase).href;

window.ApiConfig = {
  config: null,

  async load() {
    if (this.config) return this.config;
    const response = await fetch(window.appUrl("api-config.json"), {
      credentials: "include",
      cache: "no-store"
    });
    if (!response.ok) throw new Error("Configurazione API non disponibile.");
    this.config = await response.json();
    return this.config;
  },

  async endpoint(group, name) {
    await this.load();
    const value = name ? this.config.api[group][name] : this.config.api[group];
    if (group === "insertPresence" || value?.startsWith("/presenze/")) {
      return `https://${this.config.real.backendHost}${value}`;
    }
    if (typeof value === "string") {
      return `https://${this.config.real.host}${value}`;
    }
    if (typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([key, path]) => [key, `https://${this.config.real.host}${path}`])
      );
    }
    return value;
  },

  async callbackUrl() {
    await this.load();
    return `https://${this.config.real.host}/`;
  }
};
