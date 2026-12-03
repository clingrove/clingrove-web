/** Decoded token payload. */
export type TokenClaims = Record<string, unknown>;

export interface ClingroveUser {
  fullName: string;
  username?: string;
  email?: string;
  locale?: string;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** Roles from the access token's flat "roles" claim. */
export function rolesFromClaims(claims: TokenClaims | null): string[] {
  const roles = claims?.['roles'];
  return Array.isArray(roles)
    ? roles.filter((role): role is string => typeof role === 'string')
    : [];
}

export function userFromClaims(claims: TokenClaims): ClingroveUser {
  const username = text(claims['preferred_username']);
  const fullName =
    text(claims['name']) ??
    text([text(claims['given_name']), text(claims['family_name'])].filter(Boolean).join(' ')) ??
    username ??
    '';
  return {
    fullName,
    username,
    email: text(claims['email']),
    locale: text(claims['locale']),
  };
}
