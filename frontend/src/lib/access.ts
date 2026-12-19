// Role-based access rules for the prototype. Mirrors what the backend must enforce;
// the UI never treats these checks as a security boundary.
import type { AppUser, Claim, DocumentRecord, Role } from "@/types";

export function canViewClaim(user: AppUser, claim: Claim): boolean {
  return user.role !== "customer" || claim.customerId === user.customerId;
}

export function canViewFraud(role: Role): boolean {
  return role === "manager";
}

export function canViewPortfolio(role: Role): boolean {
  return role !== "customer";
}

/** Executives see masked personal data; managers and the policyholder see it in full. */
export function seesMaskedPii(role: Role): boolean {
  return role === "executive";
}

export function canViewDocument(user: AppUser, doc: DocumentRecord, claims: Claim[]): boolean {
  if (!doc.access.includes(user.role)) return false;
  if (user.role === "customer" && doc.claimId) {
    return claims.some((c) => c.id === doc.claimId && c.customerId === user.customerId);
  }
  return true;
}

export function maskPhone(v: string): string {
  return `${v.slice(0, 3)} ••••• •${v.slice(-4)}`;
}
export function maskEmail(v: string): string {
  const [name = "", domain = ""] = v.split("@");
  return `${name.slice(0, 1)}•••••@${domain}`;
}
export function maskId(v: string): string {
  return `${"•".repeat(Math.max(0, v.length - 4))}${v.slice(-4)}`;
}
export function maskAddress(v: string): string {
  const parts = v.split(",");
  return `•••••, ${parts.slice(-2).join(",").trim()}`;
}
