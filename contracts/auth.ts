import { z } from "zod";
import { roleSchema } from "./domain";

const accountId = z.string().min(1).max(128).regex(/^[^\s\p{Cc}]+$/u);

export const loginSchema = z.strictObject({ accountId });

export const identitySchema = z.strictObject({
  accountId,
  role: roleSchema,
  companyId: z.uuid(),
  companyName: z.string().min(1),
});

export const sessionClaimsSchema = z.strictObject({
  accountId,
  iat: z.int().nonnegative(),
  exp: z.int().positive(),
});

export type Identity = z.infer<typeof identitySchema>;
export type SessionClaims = z.infer<typeof sessionClaimsSchema>;
