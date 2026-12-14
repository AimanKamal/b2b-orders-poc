import type { getOrder } from "@/server/services/order-store";

export type OrderDetails = NonNullable<Awaited<ReturnType<typeof getOrder>>>;
