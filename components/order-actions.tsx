import { useRef, useState } from "react";
import type { OrderStatus, Role } from "@/contracts/domain";
import type { OrderDetails } from "@/lib/mock-orders";
import { updateOrderStatus } from "@/lib/mock-order-storage";
import { invoiceEligible, nextStatuses } from "@/lib/order-lifecycle";
import { Button } from "./ui/button";

const labels: Partial<Record<OrderStatus, string>> = {
  ACCEPTED: "Accept Order",
  REJECTED: "Reject Order",
  DISPATCHED: "Mark as Dispatched",
  IN_TRANSIT: "Mark as In Transit",
  DELIVERED: "Mark as Delivered",
};

type Props = { role: Role; order: OrderDetails; refresh: () => void };

export function OrderActions({ role, order, refresh }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState<OrderStatus>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function change(status: OrderStatus) {
    dialog.current?.close();
    setError("");
    try {
      updateOrderStatus(order.orderNumber, { status });
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Refresh and try again.");
    }
  }

  async function download() {
    setLoading(true);
    setError("");
    try {
      const { downloadInvoice } = await import("./invoice");
      await downloadInvoice(order.orderNumber);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate invoice. Try again.");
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
        <Button key={status} size="lg" variant={status === "REJECTED" ? "destructive" : "default"}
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
          {choice && <Button variant={choice === "REJECTED" ? "destructive" : "default"}
            onClick={() => change(choice)}>{labels[choice]}</Button>}
        </div>
      </dialog>
      {error && <p role="alert" className="w-full text-destructive">{error}</p>}
    </div>
  );
}
