"use client";

import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@/contracts/domain";
import { homeRoutes } from "@/lib/mock-accounts";
import { useMockAccount } from "@/lib/mock-session";

export function MockSessionGuard({
  role,
  children,
}: {
  role: Role;
  children: ReactNode;
}) {
  const account = useMockAccount();

  if (account === undefined) {
    return <p role="status">Loading workspace…</p>;
  }
  if (!account) redirect("/login");
  if (account.role !== role) redirect(homeRoutes[account.role]);

  return children;
}
