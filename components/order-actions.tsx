import { useRef, useState } from "react";
import type { OrderStatus, Role } from "@/contracts/domain";
import type { OrderDetails } from "@/contracts/order-detail";
import { ApiError, useSession } from "./session";
import { invoiceEligible, nextStatuses } from "@/lib/order-lifecycle";
import { Button } from "./ui/button";

const labels: Partial<Record<OrderStatus, string>> = {
  ACCEPTED: "Accept Order",
  REJECTED: "Reject Order",
  DISPATCHED: "Mark as Dispatched",
  IN_TRANSIT: "Mark as In Transit",
  DELIVERED: "Mark as Delivered",
};

type Props = { role: Role; order: OrderDetails; onChange: (order: OrderDetails) => void; onConflict: () => void };

export function OrderActions({ role, order, onChange, onConflict }: Props) {
  const { request } = useSession();
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState<OrderStatus>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function change(status: OrderStatus) {
    if (loading) return;
    setLoading(true);
    dialog.current?.close();
    setError("");
    try {
      const response = await request(`/api/orders/${order.id}/status`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      onChange(await response.json());
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) onConflict();
      else setError("Unable to confirm this change. Refresh to check the latest status.");
    } finally {
      setLoading(false);
    }
  }

  async function download() {
    setLoading(true);
    setError("");
    try {
      const response = await request(`/api/orders/${order.id}/invoice`);
      const filename = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1];
      if (!filename || response.headers.get("Content-Type") !== "application/pdf") throw new Error();
      const link = document.createElement("a");
      const url = URL.createObjectURL(await response.blob());
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) onConflict();
      else setError("Could not download invoice. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const actions = nextStatuses(order.status);
  const customer = role === "CUSTOMER";
  if (customer ? !invoiceEligible(order.status) : !actions.length) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {customer ? (
        <Button size="lg" disabled={loading} onClick={download}>
          {loading ? "Generating PDF…" : "Download Invoice"}
        </Button>
      ) : actions.map(status => (
        <Button disabled={loading} key={status} size="lg" variant={status === "REJECTED" ? "destructive" : "default"}
          onClick={() => {
            if (status === "ACCEPTED" || status === "REJECTED") {
              setChoice(status);
              dialog.current?.showModal();
            } else change(status);
          }}>{labels[status]}</Button>
      ))}
      <dialog ref={dialog} aria-labelledby="confirm-title" onClose={() => setChoice(undefined)}
        className="m-auto w-sm max-w-[90vw] rounded-lg border bg-card p-6 text-foreground backdrop:bg-slate-950/50">
        <p id="confirm-title" className="font-semibold">{choice && labels[choice]} · {order.orderNumber}?</p>
        <p className="my-4 text-sm">This decision cannot be undone.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => dialog.current?.close()}>Cancel</Button>
          {choice && <Button disabled={loading} variant={choice === "REJECTED" ? "destructive" : "default"}
            onClick={() => change(choice)}>{labels[choice]}</Button>}
        </div>
      </dialog>
      {error && <p role="alert" className="w-full text-destructive">{error}</p>}
    </div>
  );
}
