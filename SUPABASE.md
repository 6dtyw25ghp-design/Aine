# Áine · nube (Supabase)

## 1. Proyecto
1. Crea un proyecto en https://supabase.com
2. **SQL Editor** → pega y ejecuta `schema.sql` de este zip
3. **Authentication → Providers** → Email activado
4. **Authentication → URL configuration** → Redirect URLs:
   - `https://6dtyw25ghp-design.github.io/Aine/`
   - `https://6dtyw25ghp-design.github.io/Aine/index.html`
5. **Settings → API** → copia:
   - Project URL
   - `anon` `public` key (no uses `service_role` en el cliente)

## 2. Claves en la app
Edita `sync.js` (dos líneas al inicio):

```js
export const SUPABASE_URL = 'https://XXXX.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'eyJ...';
```

Vuelve a subir esos archivos a GitHub (y sube `VERSION`/`CACHE` si solo cambias `sync.js` y el SW no se actualiza).

## 3. Uso
Ajustes → Cuenta y sincronización → crear cuenta o entrar.  
Opcional: cifrado de extremo a extremo con una frase tuya.

Sin URL/clave, Áine funciona solo en el dispositivo.
