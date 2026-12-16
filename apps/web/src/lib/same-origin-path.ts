export function sameOriginPath(requested: string | null, appUrl: string): string {
  if (!requested) return "/member";
  try {
    const resolved = new URL(requested, appUrl);
    const base = new URL(appUrl);
    if (resolved.origin !== base.origin) return "/member";
    return `${resolved.pathname}${resolved.search}`;
  } catch {
    return "/member";
  }
}
