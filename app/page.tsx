"use client";

import { redirect } from "next/navigation";
import { homeRoutes } from "@/lib/mock-accounts";
import { useMockAccount } from "@/lib/mock-session";

export default function Home() {
  const account = useMockAccount();
  if (account === undefined) return null;
  redirect(account ? homeRoutes[account.role] : "/login");
}
