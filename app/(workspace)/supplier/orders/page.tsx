import { MockSessionGuard } from "@/components/mock-session-guard";

export default function OrdersPage() {
  return (
    <MockSessionGuard role="SUPPLIER">
      <h1 className="text-2xl font-semibold">Orders</h1>
      <p className="mt-2 text-muted-foreground">Incoming customer orders will appear here.</p>
    </MockSessionGuard>
  );
}
