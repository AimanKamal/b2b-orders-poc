import { z } from "zod";

export const purchaseOrderSchema = z.strictObject({
  shippingAddressId: z.uuid("Choose a saved shipping address."),
  items: z.array(z.strictObject({
    productId: z.uuid("Choose a catalog product."),
    quantity: z.int("Enter a positive whole quantity.").positive("Enter a positive whole quantity."),
  })).min(1, "Add at least one product.").refine(
    (items) => new Set(items.map((item) => item.productId)).size === items.length,
    "Remove duplicate products.",
  ),
});

export type PurchaseOrderInput = z.infer<typeof purchaseOrderSchema>;
