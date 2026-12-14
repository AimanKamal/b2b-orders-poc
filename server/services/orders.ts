function pending(): never {
  throw new Error("Order service not implemented");
}

export const calculateTotals: (
  items: { unitPrice: string; quantity: number }[],
) => { lineTotals: string[]; totalAmount: string } = pending;

export const businessRange: (start: string, end: string) => {
  gte: Date; lt: Date;
} = pending;

export const formatOrderNumber: (suffix: bigint, createdAt: Date) => string = pending;
