import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.ts";
import customers from "../data/customers.json" with { type: "json" };
import supplier from "../data/supplier.json" with { type: "json" };
import products from "../data/products.json" with { type: "json" };
import addresses from "../data/shipping-addresses.json" with { type: "json" };
import orders from "../data/orders.json" with { type: "json" };
import items from "../data/order-items.json" with { type: "json" };
import history from "../data/order-status-history.json" with { type: "json" };
import flags from "../data/feature-flags.json" with { type: "json" };

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

// Match only the seed primary key. A conflicting business key must fail loudly.
async function insertMissing(model, rows, primaryKey = "id") {
  for (const row of rows) {
    await model.upsert({
      where: { [primaryKey]: row[primaryKey] },
      create: row,
      update: {},
    });
  }
}

try {
  await db.$transaction(async (tx) => {
    await insertMissing(tx.customer, customers);
    await insertMissing(tx.supplier, [supplier]);
    await insertMissing(tx.product, products);
    await insertMissing(tx.shippingAddress, addresses);
    await insertMissing(tx.order, orders);
    await insertMissing(tx.orderItem, items);
    await insertMissing(tx.orderStatusHistory, history);
    await insertMissing(tx.featureFlag, Object.entries(flags).map(([key, enabled]) => ({
      key, enabled,
    })), "key");

    // Migration reserves 1..45. Advance only for additional seed suffixes.
    // Using nextval instead of setval cannot rewind concurrent allocations.
    const highest = Math.max(...orders.map(({ orderNumber }) =>
      Number(/^PO-\d{4}-(\d+)$/.exec(orderNumber)[1])
    ));
    const [state] = await tx.$queryRaw`
      SELECT last_value, is_called FROM order_number_seq
    `;
    let next = Number(state.last_value) + Number(state.is_called);
    while (next <= highest) {
      const [allocation] = await tx.$queryRaw`
        SELECT nextval('order_number_seq') AS suffix
      `;
      next = Number(allocation.suffix) + 1;
    }
  }, { timeout: 30000 });
} finally {
  await db.$disconnect();
}
