export type SuperAdminNavLink = {
  href: string;
  exact?: boolean;
};

/**
 * Pick the single most specific nav href that matches the current path.
 * Prevents broader items (e.g. billing) from staying active on sibling routes (e.g. themes).
 */
export function resolveSuperAdminActiveHref(
  pathname: string | null,
  links: SuperAdminNavLink[],
): string | null {
  if (!pathname) {
    return null;
  }

  const normalizedPath =
    pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;

  let best: { href: string; score: number } | null = null;

  for (const item of links) {
    const href =
      item.href.length > 1 && item.href.endsWith("/") ? item.href.slice(0, -1) : item.href;

    const matches = item.exact
      ? normalizedPath === href
      : normalizedPath === href || normalizedPath.startsWith(`${href}/`);

    if (!matches) {
      continue;
    }

    const score = item.exact ? href.length + 0.5 : href.length;
    if (!best || score > best.score) {
      best = { href: item.href, score };
    }
  }

  return best?.href ?? null;
}

export function isSuperAdminNavActive(
  pathname: string | null,
  links: SuperAdminNavLink[],
  href: string,
): boolean {
  return resolveSuperAdminActiveHref(pathname, links) === href;
}