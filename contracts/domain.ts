import { z } from "zod";

export const roleSchema = z.enum(["CUSTOMER", "SUPPLIER"]);
export type Role = z.infer<typeof roleSchema>;

export const orderStatusSchema = z.enum([
  "PENDING_SUPPLIER_APPROVAL",
  "ACCEPTED",
  "REJECTED",
  "DISPATCHED",
  "IN_TRANSIT",
  "DELIVERED",
]);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

export const statusUpdateSchema = z.strictObject({ status: orderStatusSchema });
