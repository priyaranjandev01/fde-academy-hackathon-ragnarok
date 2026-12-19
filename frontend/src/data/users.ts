// Synthetic users for simulated role switching. No real sign-in exists in this prototype.
import type { AppUser, Role } from "@/types";

export const USERS: Record<Role, AppUser> = {
  customer: {
    // These IDs are synthetic hackathon identities that exist in SQLite.
    // The API validates each ID against its customer/staff table and role.
    id: "CU-10020",
    name: "Priya Naik",
    initials: "PN",
    role: "customer",
    title: "Customer",
    branch: "Pune",
    customerId: "CU-10020",
    scope: "Own policies and claims only",
  },
  executive: {
    id: "ST-003",
    name: "Divya Reddy",
    initials: "DR",
    role: "executive",
    title: "Claims Executive",
    branch: "Pune Claims Hub",
    customerId: null,
    scope: "All claims · personal data masked",
  },
  manager: {
    id: "ST-031",
    name: "Lakshmi Fernandes",
    initials: "LF",
    role: "manager",
    title: "Claims Manager",
    branch: "West Zone",
    customerId: null,
    scope: "Full claim data · fraud and SIU findings",
  },
};

export const ROLE_ORDER: Role[] = ["customer", "executive", "manager"];

export function userForRole(role: Role): AppUser {
  return USERS[role];
}
