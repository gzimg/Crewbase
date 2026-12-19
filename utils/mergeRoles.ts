/**
 * Crewbase: treat everyone's roles in a workspace as one, with the permissions of
 * all of them. Firefli read only the first role, so a second role's permissions
 * were silently ignored. Returns undefined when the list is empty.
 */
export function mergeRoles<T extends { permissions?: string[] | null }>(roles: T[] | null | undefined): (T & { permissions: string[] }) | undefined {
  if (!roles || !roles.length) return undefined;
  const permissions = Array.from(new Set(roles.flatMap((r) => r.permissions || [])));
  return { ...roles[0], permissions };
}
