import { purchaseOrderSchema } from "@/contracts/order-creation";
import customers from "@/data/customers.json";
import addresses from "@/data/shipping-addresses.json";
import products from "@/data/products.json";
import supplier from "@/data/supplier.json";
import type { MockAccount } from "./mock-accounts";

export function customerFor(account?: MockAccount | null) {
  if (account?.role === "CUSTOMER") {
    return customers.find((customer) => customer.accountId === account.id);
  }
}

export function savedAddresses(customerId: string) {
  return addresses.filter((address) => address.customerId === customerId);
}

function decimal(sen: bigint) {
  const digits = sen.toString().padStart(3, "0");
  return digits.slice(0, -2) + "." + digits.slice(-2);
}

export function priceItems(items: { productId: string; quantity: number }[]) {
  let total = BigInt(0);
  let count = 0;
  const lines = items.map(({ productId, quantity }) => {
    const product = products.find((entry) => entry.id === productId);
    if (!product) throw new Error("Remove the unavailable product and choose another.");
    if (!Number.isSafeInteger(quantity) || quantity < 1) return null;
    const amount = BigInt(product.unitPrice.replace(".", "")) * BigInt(quantity);
    total += amount;
    count += quantity;
    return {
      productId, quantity, productNameSnapshot: product.name,
      unitPriceSnapshot: product.unitPrice, lineTotal: decimal(amount),
    };
  });
  const valid = lines.every((line) => line !== null) && Number.isSafeInteger(count);
  return { lines, count, totalAmount: decimal(total), valid };
}

function nextNumber(numbers: string[], now: Date) {
  const year = new Intl.DateTimeFormat("en-MY", {
    year: "numeric", timeZone: "Asia/Kuala_Lumpur",
  }).format(now);
  const prefix = `PO-${year}-`;
  let next = BigInt(1);
  for (const number of numbers) {
    if (!number.startsWith(prefix)) continue;
    const suffix = BigInt(number.slice(prefix.length));
    if (suffix >= next) next = suffix + BigInt(1);
  }
  const number = prefix + next.toString().padStart(4, "0");
  if (numbers.includes(number)) throw new Error("Order number unavailable. Please retry.");
  return number;
}

export function buildOrder(account: MockAccount, input: unknown, numbers: string[]) {
  const parsed = purchaseOrderSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const customer = customerFor(account);
  if (!customer) throw new Error("Sign in with a valid customer account.");
  const address = savedAddresses(customer.id).find((entry) => entry.id === parsed.data.shippingAddressId);
  if (!address) throw new Error("Choose a shipping address saved for this company.");
  const priced = priceItems(parsed.data.items);
  if (!priced.valid) throw new Error("Reduce the total quantity to a safe whole number.");

  const now = new Date();
  const orderId = crypto.randomUUID();
  const createdAt = now.toISOString();
  const status = "PENDING_SUPPLIER_APPROVAL";
  return {
    order: {
      id: orderId, orderNumber: nextNumber(numbers, now), customerId: customer.id,
      supplierId: supplier.id, customerNameSnapshot: customer.name,
      shippingAddressId: address.id, shippingAddressSnapshot: address.address,
      createdAt, status, totalAmount: priced.totalAmount,
    },
    items: priced.lines.map((line) => ({ id: crypto.randomUUID(), orderId, ...line! })),
    history: [{ id: crypto.randomUUID(), orderId, status, createdAt, actorRole: "CUSTOMER" }],
  };
}
