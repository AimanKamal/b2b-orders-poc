"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { SessionGuard } from "@/components/session-guard";
import { Button, buttonVariants } from "@/components/ui/button";
import { purchaseOrderSchema } from "@/contracts/order-creation";
import { ApiError, useSession } from "@/components/session";
import { json, useResource } from "@/lib/use-resource";
import { money } from "@/lib/order-format";
import { priceItems, type Product } from "@/lib/order-creation";

const card = "min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5";
const field = "mt-1 block h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3";
const warning = "text-sm text-destructive";
type Line = { product: Product; quantity: string };

type Address = { id: string; address: string; isPrimary: boolean };

export default function NewOrderPage() {
  return <SessionGuard role="CUSTOMER"><Catalogue /></SessionGuard>;
}

function Catalogue() {
  const products = useResource("/api/products", json<Product[]>);
  const addresses = useResource("/api/shipping-addresses", json<Address[]>);
  if (products.error || addresses.error) return (
    <p role="alert">Unable to load products or addresses. <Button onClick={() => {
      products.retry();
      addresses.retry();
    }}>Retry</Button></p>
  );
  if (!products.data || !addresses.data) return <p role="status">Loading order form…</p>;
  return <OrderForm products={products.data} addresses={addresses.data} />;
}

function OrderForm({ products, addresses }: { products: Product[]; addresses: Address[] }) {
  const router = useRouter();
  const { account, request } = useSession();
  const primaryAddressId = addresses.find((a) => a.isPrimary)?.id ?? "";
  const [addressId, setAddressId] = useState(primaryAddressId);
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submitted = useRef(false);

  const query = search.trim().toLowerCase();
  const available = products.filter((product) =>
    !lines.some((line) => line.product.id === product.id) &&
    (product.name.toLowerCase().includes(query) || product.id.includes(query))
  );
  const items = lines.map(({ product, quantity }) => ({
    productId: product.id, quantity: /^\d+$/.test(quantity) ? Number(quantity) : 0,
  }));
  const priced = priceItems(products, items);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitted.current) return;
    const input = purchaseOrderSchema.safeParse({ shippingAddressId: addressId, items });
    if (!input.success) return setError(input.error.issues[0].message);
    if (!priced.valid) return setError("Reduce the total quantity to a safe whole number.");
    submitted.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await request("/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      });
      const order = await response.json();
      // Cache Components can preserve this form across client navigation.
      setLines([]);
      setSearch("");
      setAddressId(primaryAddressId);
      router.replace(`/customer/orders/${order.orderNumber}`);
    } catch (cause) {
      setError(cause instanceof ApiError && [400, 404].includes(cause.status)
        ? "Check your selected products, quantities and shipping address."
        : "Could not confirm submission. Check My Orders before submitting again.");
    } finally {
      submitted.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Link className={buttonVariants({ variant: "outline" })} href="/customer/orders">
        <ArrowLeft aria-hidden /> Back to My Orders
      </Link>
      <h1 className="text-2xl font-semibold">New Order</h1>
      <form noValidate onSubmit={submit} onChange={() => setError("")}
        className="grid items-start gap-4 text-sm xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <section className={card}>
            <h2 className="text-lg font-semibold">{account?.companyName}</h2>
            <fieldset className="min-w-0 space-y-2">
              <legend className="mb-2 font-medium">Shipping address</legend>
              {!addresses.length && <p className={warning}>No saved shipping addresses available. Contact your supplier.</p>}
              {addresses.map((address) => (
                <label key={address.id} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-primary/5">
                  <input type="radio" name="address" required className="mt-1 accent-primary"
                    checked={address.id === addressId} value={address.id}
                    onChange={() => setAddressId(address.id)} />
                  <span>{address.address}{address.isPrimary && <strong className="block text-primary">Primary</strong>}</span>
                </label>
              ))}
            </fieldset>
          </section>
          <section className={card}>
            <h2 className="text-lg font-semibold">Products</h2>
            <label className="block">Search products
              <input type="search" className={field} value={search} placeholder="Name or product ID"
                onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
                onChange={(event) => setSearch(event.target.value)} />
            </label>
            <ul className="max-h-52 divide-y overflow-y-auto">
              {!available.length && <li>No more matching products available.</li>}
              {available.map((product) => (
                <li key={product.id} className="flex items-center justify-between gap-2 py-2 pr-1">
                  <div>
                    <p className="font-medium">{product.name}</p>
                    <p className="text-muted-foreground">{money(product.unitPrice)} · <span title={product.id}>{product.id.slice(0, 8)}</span></p>
                  </div>
                  <Button type="button" variant="outline" aria-label={`Add ${product.name}`}
                    onClick={() => {
                      setError("");
                      setLines([...lines, { product, quantity: "1" }]);
                    }}>Add</Button>
                </li>
              ))}
            </ul>
          </section>
          <section className={card}>
            <h2 className="text-lg font-semibold">Order items</h2>
            {!lines.length && <p className="text-muted-foreground">Add products above to review quantities and totals.</p>}
            {lines.map(({ product, quantity }, index) => {
              const line = priced.lines[index];
              return (
                <div key={product.id} className="space-y-2 border-t pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{product.name}</p>
                      <p>{money(product.unitPrice)} each</p>
                    </div>
                    <label>Quantity
                      <input className={field + " max-w-28"} inputMode="numeric" required
                        aria-label={`Quantity for ${product.name}`} aria-invalid={!line}
                        aria-describedby={!line ? product.id : undefined} value={quantity}
                        onChange={(event) => setLines(lines.map((entry, i) =>
                          i === index ? { product, quantity: event.target.value } : entry
                        ))} />
                    </label>
                    <div className="min-w-0 wrap-anywhere">Line total
                      <p className="font-semibold">{line ? money(line.lineTotal) : "—"}</p>
                    </div>
                    <Button type="button" variant="ghost" aria-label={`Remove ${product.name}`}
                      onClick={() => {
                        setLines(lines.filter((entry) => entry.product.id !== product.id));
                        setError("");
                      }}>Remove</Button>
                  </div>
                  {!line && <p id={product.id} className={warning}>Enter a whole number greater than zero.</p>}
                </div>
              );
            })}
          </section>
        </div>
        <section className={card + " xl:sticky xl:top-6"}>
          <h2 className="text-lg font-semibold">Order summary</h2>
          <dl aria-live="polite" className="space-y-3 tabular-nums">
            <div className="flex justify-between"><dt>Unique products</dt><dd>{lines.length}</dd></div>
            <div className="flex justify-between"><dt>Total quantity</dt><dd>{priced.valid ? priced.count : "—"}</dd></div>
            <div className="flex flex-wrap justify-between gap-2 border-t pt-3 text-base font-semibold">
              <dt>Grand total</dt><dd>{priced.valid ? money(priced.totalAmount) : "—"}</dd>
            </div>
          </dl>
          <p className="text-muted-foreground">Your supplier will review this purchase order for approval.</p>
          {error && <p role="alert" className={warning}>{error}</p>}
          <Button type="submit" className="h-11 w-full" disabled={saving || !addresses.length}>
            {saving ? "Submitting…" : "Submit Purchase Order"}
          </Button>
        </section>
      </form>
    </div>
  );
}
