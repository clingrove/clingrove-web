import { ClgMenuIcon } from './menu-icons';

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
  /** Line icon before the label. */
  icon?: ClgMenuIcon;
  /** Translation key of the group heading; consecutive items with the same key form a group. */
  groupKey?: string;
}

/** A run of consecutive menu items under one optional heading. */
export interface ClgMenuGroup {
  groupKey?: string;
  items: ClgMenuItem[];
}

/** Splits the items into groups wherever `groupKey` changes. */
export function groupMenuItems(items: readonly ClgMenuItem[]): ClgMenuGroup[] {
  const groups: ClgMenuGroup[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.groupKey === item.groupKey) {
      last.items.push(item);
    } else {
      groups.push({ groupKey: item.groupKey, items: [item] });
    }
  }
  return groups;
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
