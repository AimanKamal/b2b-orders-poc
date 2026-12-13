import { MockSessionGuard } from "@/components/mock-session-guard";

export default function NewOrderPage() {
  return (
    <MockSessionGuard role="CUSTOMER">
      <h1 className="text-2xl font-semibold">New Order</h1>
      <p className="mt-2 text-muted-foreground">The order form will appear here.</p>
    </MockSessionGuard>
  );
}
