/** One entry of the shell's side menu. */
export interface ClgMenuItem {
  /** Translation key of the label. */
  labelKey: string;
  /** Router link; leave out for placeholders. */
  route?: string;
  /** Shown only to users with at least one of these roles; empty or missing: everyone. */
  roles?: readonly string[];
  /** Shown but not clickable (feature not built yet). */
  disabled?: boolean;
}

/** Items the user may see: no roles required, or at least one of them held. */
export function visibleMenuItems(
  items: readonly ClgMenuItem[],
  userRoles: readonly string[],
): ClgMenuItem[] {
  return items.filter(
    (item) => !item.roles?.length || item.roles.some((role) => userRoles.includes(role)),
  );
}
