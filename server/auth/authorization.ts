import type { Identity } from "@/contracts/auth";
import type { Role } from "@/contracts/domain";

export function requireRole(identity: Identity, role: Role): Identity | Response {
  void identity;
  void role;
  throw new Error("Role guard not implemented");
}
