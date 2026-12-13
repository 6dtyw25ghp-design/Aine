# legacy

Módulos de una arquitectura anterior de Áine que **no referencia nada vivo**:
ni `index.html`, ni `app.js`, ni ningún test. Se conservan aquí (fuera de la
raíz) porque la raíz es el directorio de despliegue y el test de paridad
exige que todo `.js` de la raíz esté entre los `modulepreload` de
`index.html` y en los `ASSETS` del service worker.

Sus imports (`./model.js`, `./util.js`…) apuntaban a la raíz y ya no se
resuelven desde esta carpeta; si algún día se recupera alguno, habrá que
corregirlos.
