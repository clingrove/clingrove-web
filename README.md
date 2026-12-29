# clingrove-web

Angular 20 workspace for the Clingrove web front ends: three applications and four libraries.
Standalone components, strict TypeScript, Tailwind CSS 4, Angular CDK, Transloco (Arabic / English).

## Folder layout

```
projects/
  clinic/            Clinic app (title "Clingrove")            -> port 4200
    public/assets/i18n/{ar,en}.json   app translations
  platform/          Platform app (title "Clingrove Platform") -> port 4201
    public/assets/i18n/{ar,en}.json
  auth/              @clingrove/auth: provideClingroveAuth(), AuthService, apiTokenInterceptor,
                     roleGuard(), <clg-user-menu>
  i18n/              @clingrove/i18n: provideClingroveI18n(), LanguageService, shared keys
  scheduler/         @clingrove/scheduler: SCHEDULER_ROUTES, lazy loaded by the clinic app under
                     /scheduling; imports only ui and i18n. Its testing/ entry point is a fake API
                     for local development, never in production builds (npm run check:bundle)
  ui/                @clingrove/ui: shared presentational building blocks (ClgButton)
Dockerfile           one image per app (build arg APP=clinic|platform)
docker/nginx/        nginx server config used by both images
.github/workflows/   ci.yml (lint, format, test, build, images) and release.yml (tag v*)
```

Apps import the libraries from source through the `@clingrove/auth`, `@clingrove/i18n`,
`@clingrove/scheduler` and `@clingrove/ui` paths in `tsconfig.json`, so there is no need to build the libraries first.

## Run locally

Requires Node.js 22.12+ (or 24) and npm.

```bash
npm ci
npm run start:clinic     # http://localhost:4200
npm run start:platform   # http://localhost:4201
npm run start:intake     # http://intake.localhost:4202/c/<centerToken>
```

The self check-in app (`intake`, LLD-PAT-02) has no login. Its dev server proxies `/api` to the
gateway at `localhost:8080` with `Host: intake.localhost:8080`
([projects/intake/proxy.conf.json](projects/intake/proxy.conf.json)), so open the center QR's
link on `intake.localhost:4202`.

### Run in IDE mode

In IDE mode the dev stack (Keycloak, the APIs, the gateway) runs in Docker from
`clingrove-infra`, and the gateway forwards `app.localhost:8080` to the clinic dev server
(`host.docker.internal:4200`) and `platform.localhost:8080` to the platform dev server
(`host.docker.internal:4201`). Setup: `clingrove-infra` [docs/running/ide.md](../clingrove-infra/docs/running/ide.md).

1. Start the stack in IDE mode from `clingrove-infra`.
2. `npm run start:clinic` and/or `npm run start:platform`.
3. Open <http://app.localhost:8080> or <http://platform.localhost:8080>, not
   `localhost:4200`/`4201`: the app calls `/api` on its own origin and Keycloak only returns
   to the gateway addresses. Live reload runs through the gateway.

The dev servers listen on `0.0.0.0` and accept the `Host: host.docker.internal` the gateway
sends (`host` and `allowedHosts` in `angular.json`). **Linux:** `host.docker.internal` is the
Docker bridge gateway, so the dev server must listen on all interfaces (`0.0.0.0`, already
set), not only on `localhost`; allow ports 4200/4201 from the Docker bridge if a host
firewall blocks them. The dev server is then reachable from your network too, so use it only
on a trusted network.

### Scan ID live camera on a phone

The phone Scan ID page (`/scan/<token>`) shows the live rear camera with a card frame. Browsers
only give a page the camera (`getUserMedia`) in a secure context: HTTPS, or `localhost` on the
same device. Over plain HTTP from a phone (`http://192.168.x.x:4200`) the page falls back to the
native camera input and says why in one line.

To try the live camera on a phone on the same Wi-Fi:

1. Serve the clinic app over HTTPS on all interfaces:
   `npx ng serve clinic --ssl --host 0.0.0.0` (Angular makes a self-signed certificate).
2. Start a scan on the desk and open the QR link on the phone with the host replaced by
   `https://<your-pc-lan-ip>:4200`; accept the certificate warning once.
3. Allow the camera when the browser asks. Put the card inside the frame, flat on a dark
   surface, and tap Capture; check the preview (it shows the crop: the frame plus 12 % margin).
4. To send the photos too, the page must reach `/api` on the same origin: use an HTTPS tunnel
   or gateway in front of the stack instead of the bare dev server.

Alternatives: Chrome on Android can treat one HTTP origin as secure
(`chrome://flags/#unsafely-treat-insecure-origin-as-secure`, add `http://<lan-ip>:8080`), or use
USB port forwarding (`chrome://inspect` → Port forwarding) so the phone opens `localhost`.
Denying the camera permission, or a phone without a camera, shows the native camera fallback.
Photos stay in memory only and the camera stops after Capture, on Cancel and when the page is hidden.

## Lint, test, build

```bash
npm run lint             # ESLint (angular-eslint) on all projects
npm run format:check     # Prettier (npm run format to fix)
npm test                 # Karma unit tests for all projects (npm run test:ci for headless Chrome)
npm run e2e              # Playwright, stubbed backend; the scheduling pages on the fake API
npm run build            # production build of both apps -> dist/clinic, dist/platform
npm run build:libs       # optional: package the libraries with ng-packagr
```

## Docker

One `Dockerfile` at the repository root builds either app, chosen by the build arg `APP`
(`clinic` or `platform`): a multi-stage build on `node:22-alpine` (`npm ci`, `ng build $APP`),
served by `nginxinc/nginx-unprivileged` (non-root, port 8080). Build from the repository root:

```bash
docker build --build-arg APP=clinic   -t clingrove-web-clinic .
docker build --build-arg APP=platform -t clingrove-web-platform .
```

Run each image (open http://localhost:8080 and http://localhost:8081):

```bash
docker run --rm -p 8080:8080 clingrove-web-clinic
docker run --rm -p 8081:8080 clingrove-web-platform
```

`assets/config.json` (Keycloak authority, client, API URL) is not baked per environment.
Replace it with a mount:

```bash
docker run --rm -p 8080:8080 \
  -v "$PWD/config.clinic.json:/usr/share/nginx/html/assets/config.json:ro" \
  clingrove-web-clinic
```

nginx serves the app with an SPA fallback to `index.html`, `Cache-Control: no-store` on
`index.html` and `assets/config.json`, and long-lived caching on hashed assets. It sets no CSP or
other security headers: the gateway in front of it owns them. The image has a `HEALTHCHECK`
(`GET /` on 8080); `docker ps` shows it as `healthy`.

CI (`ci.yml`) builds all three images (clinic, platform, intake). On every pull request it builds
each image without pushing and smoke tests it (`GET /` and a deep route return the app on 8080).
On a push to `main` it pushes `ghcr.io/clingrove/clingrove-web-clinic`,
`ghcr.io/clingrove/clingrove-web-platform` and `ghcr.io/clingrove/clingrove-web-intake` tagged
`main` and `sha-<commit sha>`. Pushing a tag `vX.Y.Z` runs `release.yml`, which builds and pushes
all three images tagged `X.Y.Z`.

## Languages and RTL

- `provideClingroveI18n()` (in each app's `app.config.ts`) wires Transloco with Arabic (`ar`) as
  the default and English (`en`) available. Each language loads the app's
  `assets/i18n/{lang}.json` merged over the shared keys in `projects/i18n/src/lib/shared-translations.ts`
  (`common.*`); app keys live under `app.*`.
- `LanguageService` switches the language and sets `<html lang="…" dir="…">` (`rtl` for Arabic,
  `ltr` for English). `index.html` starts as `lang="ar" dir="rtl"` so the first paint is right.
- The choice is remembered in `localStorage` under `clingrove.lang`. The only other key there is
  `clingrove.schedule.<user ID>`, the schedule page's preferences (choices and IDs, never names).
  On login, if no choice is saved and the token has `locale` (`ar` or `en`), that language is used
  (without saving it, so a later explicit choice still wins).
- Layout uses Tailwind logical utilities only (`ms-`/`me-`, `ps-`/`pe-`, `border-s`, `text-start`,
  `start-`/`end-`), never `left`/`right` (`ml-`, `pl-`, `text-left`, …), so the same markup mirrors
  correctly in both directions.

## Login (Keycloak)

Both apps log in with Keycloak through `angular-auth-oidc-client`: Authorization Code + PKCE, refresh
tokens and silent renew (`@clingrove/auth`).

- **Runtime config**: `main.ts` reads `assets/config.json` before the app starts, so the same image
  runs in every environment (mount or replace the file per stage; nginx serves it `no-store`):

  | App      | `clientId`           | `redirectUrl` / `postLogoutRedirectUri` (dev) |
  | -------- | -------------------- | --------------------------------------------- |
  | clinic   | `clingrove-web`      | `http://app.localhost:8080`                   |
  | platform | `clingrove-platform` | `http://platform.localhost:8080`              |

  `authority` in dev is `http://127.0.0.1:8180/realms/clingrove`.

- **Feature flag** (clinic): `schedulerEnabled` (`true` / `false`) in `assets/config.json` turns the
  `/scheduling` routes and their menu section on or off. Left out, as in the committed file, it is on in development
  (`ng serve`) and off in production builds.

- **CSP**: the browser calls Keycloak's token endpoint directly, so its origin must be in
  `connect-src`. The images take it from `CSP_CONNECT_SRC` (default `http://127.0.0.1:8180`); set it
  in prod, e.g. `-e CSP_CONNECT_SRC=https://auth.example.org`.
- **Guards**: every route needs a signed-in user (signed-out users go straight to Keycloak). The
  platform app also requires the `SUPER_USER` role and shows `/no-access` otherwise. Roles come
  only from the access token's flat `roles` claim.
- **API calls**: `apiTokenInterceptor` adds `Authorization: Bearer <access token>` only to
  same-origin URLs whose path starts with `/api/`; other hosts never get the token.
- **Browser storage**: the OIDC library keeps the login state (PKCE verifier, tokens) in
  `sessionStorage`; it ends with the tab or on logout.

### Dev login

1. Start the dev stack from `clingrove-infra` (Keycloak on `127.0.0.1:8180`, gateway on
   `:8080` serving `app.localhost` and `platform.localhost`, with these images).
2. Clinic: open <http://app.localhost:8080> and sign in as `orgadmin.a`. Platform: open
   <http://platform.localhost:8080> and sign in as `super.dev`. Passwords are in the
   `clingrove-keycloak` dev realm docs.
3. First login: Keycloak asks you to set up MFA (scan the QR code with an authenticator app,
   enter the code). Later logins ask for the one-time code.
4. The header shows your full name and a logout button. `orgadmin.a` on the platform app sees the
   "no access" page.

`localhost:4200`/`4201` is not a registered return address in Keycloak. To log in while
working with `ng serve`, open it through the gateway ([Run in IDE mode](#run-in-ide-mode));
`assets/config.json` stays unchanged.
