// Expone a la interfaz solo lo necesario para saber que corre en escritorio.
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  platform: process.platform,
});
