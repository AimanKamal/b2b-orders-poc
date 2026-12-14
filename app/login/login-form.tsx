"use client";

import { useState } from "react";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import type { Role } from "@/contracts/domain";
import { homeRoutes, roleNames } from "@/lib/navigation";
import { useSession } from "@/components/session";
import type { Identity } from "@/contracts/auth";

export default function LoginForm({ accounts }: { accounts: Omit<Identity, "companyId">[] }) {
  const { account: current, login } = useSession();
  const [pending, setPending] = useState(false);
  const [role, setRole] = useState<Role>("CUSTOMER");
  const [failed, setFailed] = useState(false);
  if (current === undefined) return null;
  if (current) redirect(homeRoutes[current.role]);

  const companies = accounts.filter((account) => account.role === role);

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <form
        className="w-full max-w-md space-y-6 rounded-xl border bg-card p-6 text-card-foreground shadow-sm sm:p-8"
        onSubmit={async (event) => {
          event.preventDefault();
          const id = new FormData(event.currentTarget).get("company");
          const company = companies.find((item) => item.accountId === id);
          if (!company || pending) return;
          setPending(true);
          setFailed(false);
          try { await login(company.accountId); }
          catch { setFailed(true); }
          finally { setPending(false); }
        }}
      >
        <Brand />
        <div>
          <h1 className="text-2xl font-semibold">Demo sign-in</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Choose a fictional account to explore the workspace. No password or identity verification is required.
          </p>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Role</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["CUSTOMER", "SUPPLIER"] as const).map((value) => (
              <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm has-checked:border-primary has-checked:bg-accent">
                <input
                  type="radio"
                  name="role"
                  className="accent-primary"
                  checked={role === value}
                  onChange={() => setRole(value)}
                />
                {roleNames[value]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm font-medium">
          Company
          <select key={role} name="company" required className="mt-2 block h-11 w-full rounded-lg border border-input bg-card px-3 text-base font-normal">
            {companies.map(({ accountId: id, companyName: name }) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        </label>
        {failed && <p role="alert">Unable to sign in. Please try again.</p>}
        <Button disabled={pending} type="submit" className="h-11 w-full">
          Continue <ArrowRight aria-hidden />
        </Button>
      </form>
    </main>
  );
}
