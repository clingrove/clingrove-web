import { InjectionToken, isDevMode } from '@angular/core';
import { ClingroveAuthConfig, fetchRuntimeConfig, parseAuthConfig } from '@clingrove/auth';

/** The clinic app's runtime settings from assets/config.json: login plus feature flags. */
export interface ClinicConfig extends ClingroveAuthConfig {
  /** Opens /scheduling. Left out of the file: on in development, off in production builds. */
  schedulerEnabled: boolean;
}

export const SCHEDULER_ENABLED = new InjectionToken<boolean>('SCHEDULER_ENABLED');

export function parseClinicConfig(value: unknown, devMode = isDevMode()): ClinicConfig {
  const auth = parseAuthConfig(value);
  const flag = (value as Record<string, unknown>)['schedulerEnabled'];
  // Anything but a real boolean counts as off, so a typo never opens the feature.
  return { ...auth, schedulerEnabled: flag === undefined ? devMode : flag === true };
}

/** Fetches the runtime config before the app starts (called in main.ts). */
export async function loadClinicConfig(): Promise<ClinicConfig> {
  return parseClinicConfig(await fetchRuntimeConfig());
}
