// Unit tests must not contact production, databases, SMTP, or external providers.
const net = require('node:net');
net.Socket.prototype.connect = function () {
  throw new Error('UNIT_TEST_NETWORK_BLOCKED: real socket connections are disabled');
};

// Node 24 expone `navigator` global y `navigator.language` toma el idioma del equipo
// (es-US en un Windows local, en-US en la CI de Linux). `detectInitialLanguage` en
// src/i18n/i18n.ts lo lee, asi que sin esto la suite cambia de formatos segun la maquina.
// Fijamos es-CO solo para las pruebas; las que quieran ingles lo fijan ellas.
for (const [key, value] of [
  ['language', 'es-CO'],
  ['languages', ['es-CO']],
]) {
  try {
    Object.defineProperty(globalThis.navigator, key, { value, configurable: true });
  } catch {
    // navigator ausente o no configurable: se deja como esta.
  }
}
