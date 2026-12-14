"use client";

import { redirect } from "next/navigation";
import { homeRoutes } from "@/lib/navigation";
import { useSession } from "@/components/session";

export default function Home() {
  const { account } = useSession();
  if (account === undefined) return null;
  redirect(account ? homeRoutes[account.role] : "/login");
}
