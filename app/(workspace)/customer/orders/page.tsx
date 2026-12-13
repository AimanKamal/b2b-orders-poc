import { MockSessionGuard } from "@/components/mock-session-guard";

export default function MyOrdersPage() {
  return (
    <MockSessionGuard role="CUSTOMER">
      <h1 className="text-2xl font-semibold">My Orders</h1>
      <p className="mt-2 text-muted-foreground">Your company’s orders will appear here.</p>
    </MockSessionGuard>
  );
}
