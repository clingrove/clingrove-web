# clingrove-web

Angular 20 workspace for the Clingrove web front ends: two applications and two shared libraries.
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
  ui/                @clingrove/ui: shared presentational building blocks (ClgButton)
Dockerfile           one image per app (build arg APP=clinic|platform)
docker/nginx/        nginx server config used by both images
.github/workflows/   ci.yml (lint, format, test, build, images) and release.yml (tag v*)
```

Apps import the libraries from source through the `@clingrove/auth`, `@clingrove/i18n` and `@clingrove/ui` paths in
`tsconfig.json`, so there is no need to build the libraries first.

## Run locally

Requires Node.js 22.12+ (or 24) and npm.

```bash
npm ci
npm run start:clinic     # http://localhost:4200
npm run start:platform   # http://localhost:4201
```

## Lint, test, build

```bash
npm run lint             # ESLint (angular-eslint) on all projects
npm run format:check     # Prettier (npm run format to fix)
npm test                 # Karma unit tests for all projects (npm run test:ci for headless Chrome)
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

CI builds both images on every pull request. On `main` it pushes
`ghcr.io/clingrove/clingrove-web-clinic` and `ghcr.io/clingrove/clingrove-web-platform`
tagged `main` and `sha-<commit sha>`. Pushing a tag `vX.Y.Z` runs `release.yml`, which pushes
both images tagged `X.Y.Z`.

## Languages and RTL

- `provideClingroveI18n()` (in each app's `app.config.ts`) wires Transloco with Arabic (`ar`) as
  the default and English (`en`) available. Each language loads the app's
  `assets/i18n/{lang}.json` merged over the shared keys in `projects/i18n/src/lib/shared-translations.ts`
  (`common.*`); app keys live under `app.*`.
- `LanguageService` switches the language and sets `<html lang="…" dir="…">` (`rtl` for Arabic,
  `ltr` for English). `index.html` starts as `lang="ar" dir="rtl"` so the first paint is right.
- The choice is remembered in `localStorage` under `clingrove.lang`, the only key in localStorage.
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

`ng serve` (ports 4200/4201) is not a registered return address in Keycloak; to log in from it,
point `assets/config.json` at an address your Keycloak client allows.
