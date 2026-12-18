window.ApiConfig = {
  config: null,

  async load() {
    if (this.config) return this.config;
    const response = await fetch("/api-config.json", {
      credentials: "include",
      cache: "no-store"
    });
    if (!response.ok) throw new Error("Configurazione API non disponibile.");
    this.config = await response.json();
    return this.config;
  },

  async endpoint(group, name) {
    await this.load();
    if (name) return this.config.api[group][name];
    return this.config.api[group];
  },

  async callbackUrl() {
    await this.load();
    return `https://${this.config.real.host}/`;
  }
};
