"use client";

import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@/contracts/domain";
import { homeRoutes } from "@/lib/navigation";
import { useSession } from "@/components/session";

export function SessionGuard({
  role,
  children,
}: {
  role: Role;
  children: ReactNode;
}) {
  const { account } = useSession();

  if (account === undefined) return <p role="status">Loading workspace…</p>;
  if (!account) redirect("/login");
  if (account.role !== role) redirect(homeRoutes[account.role]);

  return children;
}
