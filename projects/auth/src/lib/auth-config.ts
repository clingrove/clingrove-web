/** Runtime auth settings for one app, read from assets/config.json so one image fits every stage. */
export interface ClingroveAuthConfig {
  /** Keycloak realm URL, e.g. http://127.0.0.1:8180/realms/clingrove. */
  authority: string;
  /** Keycloak client: clingrove-web (clinic) or clingrove-platform (platform). */
  clientId: string;
  /** The app's origin, e.g. http://app.localhost:8080. */
  redirectUrl: string;
  /** The app's origin, where Keycloak returns after logout. */
  postLogoutRedirectUri: string;
}

export const AUTH_CONFIG_URL = 'assets/config.json';

const KEYS: readonly (keyof ClingroveAuthConfig)[] = [
  'authority',
  'clientId',
  'redirectUrl',
  'postLogoutRedirectUri',
];

/** Checks that every setting is a non-empty string. */
export function parseAuthConfig(value: unknown): ClingroveAuthConfig {
  const source = (value ?? {}) as Record<string, unknown>;
  const missing = KEYS.filter((key) => typeof source[key] !== 'string' || source[key] === '');
  if (missing.length > 0) {
    throw new Error(`${AUTH_CONFIG_URL} is missing: ${missing.join(', ')}`);
  }
  const config = {} as ClingroveAuthConfig;
  for (const key of KEYS) {
    config[key] = source[key] as string;
  }
  return config;
}

/** Fetches assets/config.json as is, for an app that also keeps its own settings in it. */
export async function fetchRuntimeConfig(url = AUTH_CONFIG_URL): Promise<unknown> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Cannot load ${url}: HTTP ${response.status}`);
  }
  return response.json();
}

/** Fetches the runtime config before the app starts (call it in main.ts). */
export async function loadClingroveAuthConfig(url = AUTH_CONFIG_URL): Promise<ClingroveAuthConfig> {
  return parseAuthConfig(await fetchRuntimeConfig(url));
}
