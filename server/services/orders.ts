const hundred = BigInt(100);
const limit = BigInt("1000000000000000000000000");

export class AmountOverflow extends Error {}

function money(sen: bigint) {
  if (sen >= limit) throw new AmountOverflow();
  return (sen / hundred).toString() + "." + (sen % hundred).toString().padStart(2, "0");
}

export function calculateTotals(items: { unitPrice: string; quantity: number }[]) {
  let total = BigInt(0);
  const lineTotals = items.map(({ unitPrice, quantity }) => {
    const [whole, fraction = ""] = unitPrice.split(".");
    const amount = BigInt(whole + fraction.padEnd(2, "0")) * BigInt(quantity);
    total += amount;
    return money(amount);
  });
  return { lineTotals, totalAmount: money(total) };
}

export function businessRange(start?: string, end?: string) {
  const bounds: { gte?: Date; lt?: Date } = {};
  if (start) bounds.gte = new Date(start + "T00:00:00+08:00");
  if (end) {
    const next = new Date(end + "T00:00:00+08:00");
    next.setUTCDate(next.getUTCDate() + 1);
    bounds.lt = next;
  }
  return bounds;
}

const year = new Intl.DateTimeFormat("en-MY", { timeZone: "Asia/Kuala_Lumpur", year: "numeric" });

export function formatOrderNumber(suffix: bigint, createdAt: Date) {
  return "PO-" + year.format(createdAt) + "-" + suffix.toString().padStart(4, "0");
}
