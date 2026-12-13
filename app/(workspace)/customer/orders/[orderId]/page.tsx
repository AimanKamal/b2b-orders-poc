"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { MockSessionGuard } from "@/components/mock-session-guard";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { customerOrders, findOrder } from "@/lib/mock-orders";
import { useMockAccount } from "@/lib/mock-session";

export default function OrderPage() {
  return (
    <Suspense fallback={<p>Loading order…</p>}>
      <MockSessionGuard role="CUSTOMER">
        <OrderDestination />
      </MockSessionGuard>
    </Suspense>
  );
}

function OrderDestination() {
  const { orderId } = useParams<{ orderId: string }>();
  const order = findOrder(customerOrders(useMockAccount()), orderId);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">
        {order ? `Order ${order.orderNumber}` : "Order not found."}
      </h1>
      {order && <p><OrderStatusBadge status={order.status} /></p>}
      <Link className="text-primary underline" href="/customer/orders">Back to My Orders</Link>
    </div>
  );
}
