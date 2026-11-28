export const PUBLIC_PATHS = new Set([
  "/",
  "/try",
  "/signin",
  "/privacy",
  "/terms",
  "/auth/callback",
]);

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/results/")) return true;
  return false;
}
