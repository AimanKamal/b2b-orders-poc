"use client";

import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, LogOut, Plus } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { homeRoutes, roleNames } from "@/lib/navigation";
import { useSession } from "@/components/session";

const navigation = {
  CUSTOMER: [
    { href: homeRoutes.CUSTOMER, label: "My Orders", icon: ClipboardList },
    { href: "/customer/orders/new", label: "New Order", icon: Plus },
  ],
  SUPPLIER: [
    { href: homeRoutes.SUPPLIER, label: "Orders", icon: ClipboardList },
  ],
};

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh md:flex">
      <Suspense fallback={null}>
        <WorkspaceSidebar />
      </Suspense>
      <main className="min-w-0 flex-1 p-5 md:p-10">{children}</main>
    </div>
  );
}

function WorkspaceSidebar() {
  const pathname = usePathname();
  const { account, logout } = useSession();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!account) return null;
  const links = navigation[account.role];

  return (
    <aside className="flex flex-col gap-4 border-b bg-sidebar p-4 text-sidebar-foreground md:w-64 md:shrink-0 md:gap-8 md:border-r md:border-b-0 md:p-5">
      <Brand />
      <nav aria-label="Workspace" className="flex gap-1 md:flex-col">
        {links.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-primary aria-[current=page]:text-sidebar-primary-foreground"
          >
            <Icon aria-hidden className="size-4" />
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-sidebar-border pt-4 md:flex-col md:items-start">
        <div className="text-sm">
          <p className="font-semibold">{account.companyName}</p>
          <p className="text-sidebar-foreground/80">{roleNames[account.role]}</p>
        </div>
        <Button variant="outline" className="h-11 text-foreground md:w-full" disabled={pending} onClick={async () => {
          setPending(true);
          setFailed(false);
          try { await logout(); }
          catch { setFailed(true); }
          finally { setPending(false); }
        }}>
          <LogOut aria-hidden /> Sign out
        </Button>
        {failed && <p role="alert">Unable to sign out. Please retry.</p>}
      </div>
    </aside>
  );
}
