# Mis repos

App web para administrar tus repositorios de GitHub desde un solo lugar. Se publica en **https://sbranda.github.io/repos/**.

La puede usar **cualquier persona con una cuenta de GitHub**: cada uno entra con **Entrar con GitHub** (o con su propio token) y ve sus propios repos. La app habla directo con `api.github.com` desde tu navegador, así que nadie más ve tus datos ni tu token. El único servidor es uno chico que se usa una vez al entrar con GitHub (ver más abajo).

## Qué hace

- Lista todos tus repos (públicos y privados) con buscador y filtros por estado, visibilidad, lenguaje, antigüedad del último push y forks.
- Muestra el detalle de cada repo: ramas, PRs abiertos, issues abiertos y el resultado del último CI de la rama principal.
- Pestaña **Resumen**: totales, repos por lenguaje, antigüedad del último cambio, repos inactivos hace más de un año, y tus PRs e issues abiertos en todos los repos.
- En el detalle de cada repo muestra el README y los últimos commits de la rama principal.
- Muestra si cada repo tiene sitio en GitHub Pages, con link directo, y permite activarlo, cambiar desde qué rama o carpeta se publica, o desactivarlo.
- Permite renombrar, cambiar la descripción, el sitio web y la visibilidad, y archivar o desarchivar.
- Crea repos nuevos en tu cuenta o en una organización, con descripción, visibilidad, etiquetas, plantilla (tus repos marcados como *Template repository*), licencia, `.gitignore`, README y GitHub Pages.
- Acciones en lote sobre varios repos a la vez: archivar, desarchivar, hacer privados o públicos.
- Todo cambio pide confirmación antes de aplicarse. Borrar repos no está disponible a propósito.

## Instalarla como app (PWA)

La app se puede instalar en el celular o la computadora:

- **Chrome o Edge (Android, Windows, Mac, Linux):** tocá **Instalar app** en la barra de arriba, o el ícono de instalar en la barra de direcciones.
- **iPhone o iPad (Safari):** botón Compartir → **Agregar a pantalla de inicio**.

Instalada se abre en su propia ventana y carga aunque no haya conexión. Los datos de tus repos y el token nunca se guardan en caché: sin internet solo se ve la pantalla, y los cambios necesitan conexión.

## Cómo entrar

La forma más simple es el botón **Entrar con GitHub**: GitHub te pregunta si le das acceso a "Mis repos" y volvés adentro, sin crear nada. Pide los permisos `repo` y `security_events` (lo mismo que un token classic), así que ve tus repos y los de tus organizaciones.

Si preferís elegir permisos más finos, también podés entrar con un **token personal**:

1. Creá un [fine-grained token](https://github.com/settings/personal-access-tokens/new).
2. En **Repository access** elegí **All repositories**.
3. En **Permissions → Repository** dale **Administration: Read and write**, **Pages: Read and write** y **Contents**, **Actions**, **Issues**, **Pull requests** y **Dependabot alerts: Read-only**.

El token queda guardado solo en tu navegador y se envía únicamente a `api.github.com`. Con **Salir** se borra junto con la lista guardada, así que en una compu compartida cada persona puede entrar con su cuenta. Los favoritos se guardan aparte para cada cuenta.

### Repos de organizaciones

La app muestra tus repos y los de las organizaciones de las que sos miembro, siempre que el token los deje ver. Si hay más de una cuenta aparece un selector arriba para elegir cuál mirar (o todas juntas); Resumen, Pendientes y Seguridad siguen esa elección.

- Un **fine-grained token** sirve para una sola cuenta: en **Resource owner** elegís tu usuario o una organización. Para una organización puede hacer falta que un admin lo apruebe.
- Para ver tu cuenta y tus organizaciones juntas, usá un [token classic](https://github.com/settings/tokens/new?scopes=repo,security_events&description=Mis%20repos) con los permisos `repo` y `security_events`. Si la organización usa SSO, autorizá el token con **Configure SSO**.
- Los repos nuevos se crean siempre en tu cuenta personal.

## Entrar con GitHub: cómo está armado

GitHub Pages no puede guardar secretos, y para cambiar el permiso que da GitHub por un token hace falta el *client secret* de una OAuth App. Por eso hay un servidor chico en [`worker/index.js`](worker/index.js) (Cloudflare Worker, plan gratis): recibe el código que GitHub le da a la app, lo cambia por el token y se lo devuelve. No guarda nada y solo acepta pedidos de `https://sbranda.github.io`.

Para configurarlo una vez:

1. **Cloudflare** (cuenta gratis): *Workers & Pages → Create → Start with Hello World*, nombre `mis-repos-login`, *Deploy*. Después *Edit code*, reemplazá todo por el contenido de `worker/index.js` y *Deploy*. Anotá la dirección (`https://mis-repos-login.<algo>.workers.dev`).
2. **GitHub**: [New OAuth App](https://github.com/settings/applications/new) con *Homepage URL* y *Redirect URI* (o *Authorization callback URL*) `https://sbranda.github.io/repos/`. Dejá **sin tildar** *Expire user access tokens*: la app no renueva el acceso sola. Copiá el *Client ID* y tocá *Generate a new client secret*.
3. **Cloudflare**, en el Worker: *Settings → Variables and Secrets*. Agregá `GITHUB_CLIENT_ID` (Text) y `GITHUB_CLIENT_SECRET` (**Secret**) y *Deploy*. Abrí la dirección del Worker: tiene que decir "funcionando".
4. **Este repo**: *Settings → Secrets and variables → Actions → Variables*, agregá `OAUTH_CLIENT_ID` (el Client ID) y `OAUTH_WORKER_URL` (la dirección del Worker). En el próximo deploy aparece el botón.

Sin esas dos variables la app se publica igual, sin el botón, y se entra solo con token. Si tu copia vive en otro dominio, cargá `ALLOWED_ORIGINS` en el Worker (por ejemplo `https://otro.github.io`).

## Tener tu propia copia

Si preferís publicarla en tu cuenta: hacé un fork, en **Settings → Pages** elegí **GitHub Actions** como Source y hacé un push a `main`. Queda en `https://<tu-usuario>.github.io/repos/`. Si le cambiás el nombre al repo, cambiá también `base` en `vite.config.ts` y las rutas de `public/manifest.webmanifest`.

## Publicación

Cada push a `main` se publica solo con GitHub Actions (`.github/workflows/deploy.yml`), siempre que pasen las pruebas
automáticas: si alguna falla, no se publica y queda andando la versión anterior. La primera vez hay que ir a
**Settings → Pages** del repo y en **Source** elegir **GitHub Actions**.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173/repos/
npm run build    # genera dist/
npm test         # pruebas automáticas (npm run test:watch las repite al guardar)
```

Las pruebas usan Vitest y Testing Library, en `src/test/`. Corren en un navegador simulado (jsdom) contra una API de
GitHub de mentira (`src/test/fakeGitHub.ts`), así no hace falta token ni internet. Corren en cada PR y antes de publicar.

Stack: React 19, Vite y TypeScript, sin dependencias extra. Para probar *Entrar con GitHub* en local, corré con `VITE_OAUTH_CLIENT_ID` y `VITE_OAUTH_WORKER_URL` (el callback de la OAuth App tiene que apuntar a tu dirección local). La API de GitHub se llama con `fetch` desde `src/github.ts`.
