import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { identitySchema } from "@/contracts/auth";
import LoginForm from "./login-form";

const choices = z.array(identitySchema.omit({ companyId: true })).min(1)
  .refine(rows => new Set(rows.map(row => row.accountId)).size === rows.length);

async function ConfiguredLogin() {
  await connection();
  let accounts;
  try {
    accounts = choices.parse(JSON.parse(process.env.DEMO_ACCOUNTS ?? ""));
  } catch {
    return <p role="alert">Demo sign-in is unavailable. Check the account configuration.</p>;
  }
  return <LoginForm accounts={accounts} />;
}

export default function Login() {
  return <Suspense fallback={null}><ConfiguredLogin /></Suspense>;
}
