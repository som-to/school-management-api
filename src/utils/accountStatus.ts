type AccountStatus = "active" | "inactive" | "suspended" | "pending";

/** Suspended and inactive accounts can't log in or keep using a login they already have. */
export function isBlocked(status: AccountStatus): boolean {
  return status === "suspended" || status === "inactive";
}

/** The login status that goes with a student or teacher status. Graduates and staff on leave keep their login. */
export function accountStatusFor(recordStatus: string): AccountStatus {
  return recordStatus === "suspended" || recordStatus === "inactive" ? recordStatus : "active";
}

/** The status shown for a student or teacher record. */
export function shownStatus(isActive: boolean | null, account: AccountStatus): "active" | "inactive" | "suspended" {
  if (isActive) return "active";
  return account === "suspended" ? "suspended" : "inactive";
}
