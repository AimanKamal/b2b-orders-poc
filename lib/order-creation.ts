export type Product = { id: string; name: string; unitPrice: string };

function decimal(sen: bigint) {
  const digits = sen.toString().padStart(3, "0");
  return digits.slice(0, -2) + "." + digits.slice(-2);
}

export function priceItems(products: Product[], items: { productId: string; quantity: number }[]) {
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
