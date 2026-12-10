/** Only the token-authorized empty-database bootstrap may create the first admin. */
export function isInitialSetupAllowed(adminCount: number, hasSetupToken: boolean): boolean {
  return adminCount === 0 && hasSetupToken;
}
