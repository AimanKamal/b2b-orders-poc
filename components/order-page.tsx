"use client";

import { ArrowLeft, Check, CircleCheck, CircleX, ClipboardList, PackageCheck, Route, Truck, X } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useState } from "react";
import type { OrderStatus, Role } from "@/contracts/domain";
import { homeRoutes, roleNames } from "@/lib/navigation";
import type { OrderDetails } from "@/contracts/order-detail";
import { ApiError } from "./session";
import { json, useResource } from "@/lib/use-resource";
import { money, timestamp } from "@/lib/order-format";
import { SessionGuard } from "./session-guard";
import { Button, buttonVariants } from "./ui/button";
import { OrderStatusBadge } from "./order-status-badge";
import styles from "./order-timeline.module.css";
import { OrderActions } from "./order-actions";

const panel = "space-y-4 rounded-lg border bg-card p-4 sm:p-6";
const stages: OrderStatus[] = ["PENDING_SUPPLIER_APPROVAL", "ACCEPTED", "DISPATCHED", "IN_TRANSIT", "DELIVERED"];

const presentation = {
  PENDING_SUPPLIER_APPROVAL: { label: "Placed", icon: ClipboardList },
  ACCEPTED: { label: "Accepted", icon: CircleCheck },
  REJECTED: { label: "Rejected", icon: CircleX },
  DISPATCHED: { label: "Dispatched", icon: Truck },
  IN_TRANSIT: { label: "In Transit", icon: Route },
  DELIVERED: { label: "Delivered", icon: PackageCheck },
} satisfies Record<OrderStatus, { label: string; icon: typeof Check }>;

function Logistics({ status }: { status: OrderStatus }) {
  const rejected = status === "REJECTED";
  const steps = rejected ? [stages[0], status] : stages;
  const current = steps.indexOf(status);
  return (
    <section aria-label="Logistics" className={`${panel} ${styles.card}`}>
      <p className="font-semibold">Order progress</p>
      <ol className={styles.progress}>
        {steps.map((step, index) => {
          const active = index === current;
          const complete = index < current || step === "DELIVERED" && active;
          const color = active && rejected ? "bg-red-700 text-white ring-4 ring-red-100"
            : active ? "bg-primary text-primary-foreground ring-4 ring-primary/20"
            : complete ? "bg-primary text-primary-foreground"
            : "border-2 border-input bg-card text-muted-foreground";
          return (
            <li key={step} aria-current={active ? "step" : undefined} data-complete={complete} className="text-sm">
              <span aria-hidden className={`${styles.marker} font-semibold ${color}`}>
                {complete ? <Check size={18} /> : step === "REJECTED" ? <X size={18} /> : index + 1}
              </span>
              <span className={active ? "font-semibold" : complete ? "font-medium" : "text-muted-foreground"}>
                <span className="sr-only">{complete ? "Completed" : active ? "Current" : "Upcoming"} </span>
                {presentation[step].label}
              </span>
            </li>
          );
        })}
      </ol>
      {rejected && <p>This order was rejected by the supplier. It will not be delivered.</p>}
    </section>
  );
}

function History({ history }: Pick<OrderDetails, "history">) {
  return (
    <section aria-label="Status history" className={panel}>
      <p className="font-semibold">Status history</p>
      <ol className={`${styles.history} text-sm`}>
        {history.map(event => {
          const { icon: Icon, label } = presentation[event.status];
          return (
            <li key={event.id}>
              <span className={`${styles.marker} ${event.status === "REJECTED" ? "bg-red-100 text-red-800" : "bg-teal-50 text-teal-800"}`}>
                <Icon size={17} aria-hidden />
              </span>
              <div className={styles.event}>
                <p className="font-semibold">Order {label.toLowerCase()}</p>
                <p>By {roleNames[event.actorRole]}</p>
                <time className="tabular-nums" dateTime={event.createdAt}>{timestamp(event.createdAt)}</time>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Purchase({ order }: { order: OrderDetails }) {
  return (
    <section aria-label="Purchase" className={panel}>
      <dl className="grid gap-4 sm:grid-cols-2 [&_dt]:text-sm [&_dt]:text-muted-foreground">
        <div><dt>Customer</dt><dd>{order.customerNameSnapshot}</dd></div>
        <div><dt>Ship to</dt><dd className="whitespace-pre-line">{order.shippingAddressSnapshot}</dd></div>
      </dl>
      <div className="overflow-x-auto">
        <table className="w-full text-right text-sm whitespace-nowrap tabular-nums [&_td]:p-3 [&_th]:p-3">
          <thead className="bg-secondary">
            <tr><th className="text-left">Product</th><th>Unit price</th><th>Quantity</th><th>Line total</th></tr>
          </thead>
          <tbody>
            {order.items.map(item => (
              <tr key={item.id} className="border-b">
                <th scope="row" className="text-left font-medium">{item.productNameSnapshot}</th>
                <td>{money(item.unitPriceSnapshot)}</td><td>{item.quantity}</td><td>{money(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-right font-semibold">Grand total · {money(order.totalAmount)}</p>
    </section>
  );
}

export function OrderPage({ role }: { role: Role }) {
  return (
    <Suspense fallback={<p>Loading order…</p>}>
      <SessionGuard role={role}><Tracking role={role} /></SessionGuard>
    </Suspense>
  );
}

function Tracking({ role }: { role: Role }) {
  const { orderId } = useParams<{ orderId: string }>();
  return <Detail key={orderId} role={role} orderId={orderId} />;
}

function Detail({ role, orderId }: { role: Role; orderId: string }) {
  const [notice, setNotice] = useState("");
  const { data: order, error, retry, replace } = useResource(
    "/api/orders/" + encodeURIComponent(orderId), json<OrderDetails>,
  );
  if (!order && !error) return <p role="status">{notice} Loading order…</p>;
  if (error && !(error instanceof ApiError && [400, 404].includes(error.status))) {
    return <p role="alert">{notice} Unable to load order. <Button onClick={retry}>Retry</Button></p>;
  }
  return (
    <div className="space-y-5 wrap-anywhere">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{order ? `Order ${order.orderNumber}` : "Order not found."}</h1>
        {order && <OrderStatusBadge status={order.status} />}
      </div>
      {order && <>
        <p className="text-sm">Placed <time dateTime={order.createdAt}>{timestamp(order.createdAt)}</time></p>
        {notice && <p role="alert">{notice}</p>}
        <OrderActions key={order.id} role={role} order={order} onChange={updated => {
          setNotice("");
          replace(updated);
        }} onConflict={() => {
          setNotice("This order has changed. Review the latest status before continuing.");
          retry();
        }} />
        <Logistics status={order.status} />
        <Purchase order={order} />
        <History history={order.history} />
      </>}
      <Link className={buttonVariants({ variant: "outline" })} href={homeRoutes[role]}>
        <ArrowLeft aria-hidden /> Back to {role === "CUSTOMER" ? "My Orders" : "Orders"}
      </Link>
    </div>
  );
}
