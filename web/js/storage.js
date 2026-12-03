// Capa de persistencia. Usa localStorage, que existe tanto en el navegador
// como en Electron (en Electron se guarda en la carpeta de datos de la app),
// así que los datos se conservan al cerrar y volver a abrir.
const Storage = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  },
  remove(key) {
    localStorage.removeItem(key);
  },
};
