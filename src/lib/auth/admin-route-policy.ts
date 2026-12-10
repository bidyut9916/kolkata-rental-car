export const ADMIN_BOOTSTRAP_HEADER = "x-kcr-admin-bootstrap";

/** Login and token-gated setup routes have their own narrowly scoped protections. */
export function isAdminBootstrapPath(pathname: string): boolean {
  return pathname === "/admin/login" || pathname === "/admin/setup" || pathname.startsWith("/admin/setup/");
}
