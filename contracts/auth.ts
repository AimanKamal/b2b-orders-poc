import type { Role } from "./domain";

export type Identity = {
  accountId: string;
  role: Role;
  companyId: string;
  companyName: string;
};

export type SessionClaims = {
  accountId: string;
  iat: number;
  exp: number;
};
