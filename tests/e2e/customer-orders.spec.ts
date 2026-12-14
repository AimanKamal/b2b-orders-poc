import { Client } from "pg";
import { databaseURL } from "../../playwright/database";
import { expect, test, type Page } from "./fixtures";

const listing = "/customer/orders";

async function signIn(page: Page, company = "Fern & Finch Retail") {
  await page.goto("/login");
  await page.getByRole("radio", { name: "Customer" }).check();
  await page.getByRole("combobox", { name: "Company" }).selectOption({ label: company });
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(listing);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "My Orders" })).toBeVisible();
  const table = main.getByRole("table", { name: "Orders" });
  const nav = main.getByRole("navigation", { name: "Order pages" });
  return {
    main, table, nav,
    ids: table.getByRole("rowheader"),
    count: main.getByRole("status"),
    search: main.getByRole("searchbox", { name: "Search order ID" }),
    status: main.getByRole("combobox", { name: "Status" }),
    from: main.getByLabel("From (MYT)"),
    to: main.getByLabel("To (MYT)"),
    clear: main.getByRole("button", { name: "Clear Filters" }),
    next: nav.getByRole("button", { name: "Next" }),
    previous: nav.getByRole("button", { name: "Previous" }),
    select: nav.getByRole("combobox", { name: "Go to page" }),
  };
}

async function pauseSearchClock(page: Page) {
  const time = new Date("2026-12-13T00:00:00Z");
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 60_000));
}

test("ORD-E01 — multi-page customer navigation and boundaries", async ({ page }) => {
  const { count, ids, next, previous, select } = await signIn(page);
  async function checkPage(number: number, first: string) {
    await expect(count).toHaveText(`38 matching orders · Page ${number} of 4`);
    await expect(select).toHaveValue(String(number));
    await expect(ids).toHaveCount(number === 4 ? 8 : 10);
    await expect(ids.first()).toHaveText(first);
  }
  await checkPage(1, "PO-2026-0045");
  await expect(select.getByRole("option")).toHaveCount(4);
  await expect(previous).toBeDisabled();
  await next.click();
  await checkPage(2, "PO-2026-0033");
  await select.selectOption("4");
  await checkPage(4, "PO-2026-0009");
  await expect(next).toBeDisabled();
  await previous.click();
  await checkPage(3, "PO-2026-0021");
});

test("ORD-E02 — single-page customer", async ({ page }) => {
  const { count, ids, nav } = await signIn(page, "Copper Cove Grocers");
  await expect(count).toHaveText("7 matching orders · Page 1 of 1");
  await expect(ids).toHaveCount(7);
  await expect(nav).toBeHidden();
});

test("ORD-E03 — first-order empty state and New Order navigation", async ({ page }) => {
  const { main, count, table, nav } = await signIn(page, "Larch Lane Market");
  await expect(count).toHaveText("0 matching orders");
  await expect(table).toBeHidden();
  await expect(main.getByText(/No orders yet.*first purchase order/)).toBeVisible();
  await expect(nav).toBeHidden();
  await main.getByRole("link", { name: "New Order" }).click();
  await expect(page).toHaveURL(listing + "/new");
  await expect(main.getByRole("heading", { name: "New Order" })).toBeVisible();
});

test("ORD-E04 — partial and complete searches apply at 400 ms", async ({ page }) => {
  const { search, count, ids } = await signIn(page);
  await pauseSearchClock(page);
  await search.fill("po-2026-004");
  await page.clock.runFor(399);
  await expect(page).toHaveURL(listing);
  await expect(count).toContainText("38 matching orders");
  await expect(ids).toHaveCount(10);
  await page.clock.runFor(1);
  await expect(ids).toHaveText([
    "PO-2026-0045", "PO-2026-0044", "PO-2026-0043", "PO-2026-0041", "PO-2026-0040",
  ]);
  await search.fill("PO-2026-0043");
  await page.clock.runFor(400);
  await expect(ids).toHaveText(["PO-2026-0043"]);
});

test("ORD-E05 — reactive combined filters reset pagination", async ({ page }) => {
  const { count, next, status, from, to, search, ids } = await signIn(page);
  await next.click();
  await expect(count).toContainText("Page 2 of 4");
  await status.selectOption("ACCEPTED");
  await expect(count).toHaveText("7 matching orders · Page 1 of 1");
  await expect(page).toHaveURL(listing + "?status=ACCEPTED");
  await from.fill("2026-10-06");
  await expect(count).toContainText("5 matching orders");
  await to.fill("2026-11-21");
  await expect(count).toContainText("4 matching orders");
  await search.fill("003");
  await expect(count).toHaveText("2 matching orders · Page 1 of 1");
  await expect(ids).toHaveText(["PO-2026-0038", "PO-2026-0033"]);
});

test("ORD-E06 — immediate date constraints and recovery retain applied results", async ({ page }) => {
  const { from, to, ids, main } = await signIn(page);
  await from.fill("2026-12-05");
  await expect(to).toHaveAttribute("min", "2026-12-05");
  await to.fill("2026-12-08");
  await expect(from).toHaveAttribute("max", "2026-12-08");
  const valid = ["PO-2026-0044", "PO-2026-0043"];
  await expect(ids).toHaveText(valid);
  const url = page.url();
  await to.fill("2026-12-04");
  await expect(to).toHaveAttribute("aria-invalid", "true");
  await expect(main.getByRole("alert")).toHaveText("To must be on or after From.");
  await expect(page).toHaveURL(url);
  await expect(ids).toHaveText(valid);
  await to.fill("2026-12-05");
  await expect(to).toHaveAttribute("aria-invalid", "false");
  await expect(main.getByRole("alert")).toBeHidden();
  await expect(ids).toHaveText(["PO-2026-0043"]);
  await expect(page).toHaveURL(listing + "?start=2026-12-05&end=2026-12-05");
});

test("ORD-E07 — no results and Clear Filters recovery", async ({ page }) => {
  const { main, search, count, ids, nav, clear } = await signIn(page);
  await search.fill("PO-2026-9999");
  await expect(main.getByText(/No orders match these filters/)).toBeVisible();
  await expect(main.getByText(/No orders yet/)).toBeHidden();
  await expect(count).toHaveText("0 matching orders");
  await expect(nav).toBeHidden();
  await clear.click();
  await expect(search).toHaveValue("");
  await expect(count).toHaveText("38 matching orders · Page 1 of 4");
  await expect(ids).toHaveCount(10);
  await expect(nav).toBeVisible();
});

test("ORD-E08 — URL, refresh, direct navigation and browser history", async ({ page }) => {
  const { search, status, from, to, next, ids, count, select } = await signIn(page);
  const paged = listing + "?start=2026-11-02&end=2026-12-12&q=po&page=2";
  const direct = listing + "?q=004&status=ACCEPTED";
  async function expectSecondPage() {
    await expect(page).toHaveURL(paged);
    await expect(search).toHaveValue("po");
    await expect(status).toHaveValue("");
    await expect(from).toHaveValue("2026-11-02");
    await expect(to).toHaveValue("2026-12-12");
    await expect(select).toHaveValue("2");
    await expect(count).toHaveText("12 matching orders · Page 2 of 2");
    await expect(ids).toHaveText(["PO-2026-0033", "PO-2026-0032"]);
  }
  async function expectDirect() {
    await expect(page).toHaveURL(direct);
    await expect(search).toHaveValue("004");
    await expect(status).toHaveValue("ACCEPTED");
    await expect(from).toHaveValue("");
    await expect(to).toHaveValue("");
    await expect(ids).toHaveText(["PO-2026-0043"]);
  }
  await from.fill("2026-11-02");
  await to.fill("2026-12-12");
  await search.fill("po");
  await expect(page).toHaveURL(/q=po$/);
  await next.click();
  await expectSecondPage();
  await page.goBack();
  await expect(count).toHaveText("12 matching orders · Page 1 of 2");
  await expect(select).toHaveValue("1");
  await expect(ids.first()).toHaveText("PO-2026-0045");
  await page.goForward();
  await expectSecondPage();
  await page.reload();
  await expectSecondPage();
  await page.goto(direct);
  await expectDirect();
  await page.goBack();
  await expectSecondPage();
  await page.goForward();
  await expectDirect();
});

test("ORD-E09 — pending searches merge newer status and respect clearing", async ({ page }) => {
  const { search, status, ids, clear, count } = await signIn(page);
  await pauseSearchClock(page);
  await search.fill("004");
  await status.selectOption("ACCEPTED");
  await expect(page).toHaveURL(listing + "?status=ACCEPTED");
  await page.clock.runFor(400);
  await expect(page).toHaveURL(listing + "?status=ACCEPTED&q=004");
  await expect(status).toHaveValue("ACCEPTED");
  await expect(search).toHaveValue("004");
  await expect(ids).toHaveText(["PO-2026-0043"]);
  await search.fill("003");
  await page.clock.runFor(200);
  await clear.click();
  await expect(page).toHaveURL(listing);
  await page.clock.runFor(401);
  await expect(page).toHaveURL(listing);
  await expect(search).toHaveValue("");
  await expect(status).toHaveValue("");
  await expect(count).toHaveText("38 matching orders · Page 1 of 4");
  await expect(ids).toHaveCount(10);
});

test("ORD-E10 — Track Order destination and return", async ({ page }) => {
  const { main, table, count } = await signIn(page);
  const action = table.getByRole("link", { name: "Track Order for PO-2026-0045" });
  await expect(action).toContainText("Track Order");
  await action.click();
  await expect(page).toHaveURL(listing + "/PO-2026-0045");
  await expect(main.getByRole("heading")).toHaveText("Order PO-2026-0045");
  await expect(main.getByText("IN TRANSIT", { exact: true }).filter({ visible: true })).toBeVisible();
  await main.getByRole("link", { name: "Back to My Orders" }).click();
  await expect(page).toHaveURL(listing);
  await expect(count).toContainText("38 matching orders");
});

test("ORD-E11 — mock ownership guard treats foreign and unknown orders alike", async ({ page }) => {
  const { main } = await signIn(page);
  for (const number of ["PO-2026-0006", "PO-2026-9999"]) {
    await page.goto(listing + "/" + number);
    await expect(main.getByRole("heading")).toHaveText("Order not found.");
    await expect(main).toHaveText(/^\s*Order not found\.\s*Back to My Orders\s*$/);
  }
});

test("ORD-E12 — mobile filters, pagination and contained table scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { table, ids, from, count, next, main } = await signIn(page);
  const overflow = () => page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
  await expect.poll(overflow).toBe(0);
  await from.scrollIntoViewIfNeeded();
  await expect(from).toBeInViewport({ ratio: 1 });
  await from.fill("2026-11-02");
  await expect(count).toHaveText("12 matching orders · Page 1 of 2");
  await next.scrollIntoViewIfNeeded();
  await expect(next).toBeInViewport({ ratio: 1 });
  await next.click();
  await expect(ids).toHaveText(["PO-2026-0033", "PO-2026-0032"]);
  const wrapper = table.locator("..");
  await expect(wrapper).toHaveCSS("overflow-x", "auto");
  await expect.poll(() => wrapper.evaluate(el => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
  const track = table.getByRole("link", { name: "Track Order for PO-2026-0033" });
  await track.scrollIntoViewIfNeeded();
  await expect.poll(() => wrapper.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  await expect(track).toBeInViewport();
  await expect.poll(overflow).toBe(0);
  await track.click();
  await expect(main.getByRole("heading")).toHaveText("Order PO-2026-0033");
});

const rice = "Jasmine rice 5 kg";
const oats = "Rolled oats 1 kg";

async function newOrder(page: Page) {
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "New Order" }).click();
  await expect(page.getByRole("heading", { name: "Order summary" })).toBeVisible();
}

async function addProduct(page: Page, name: string, quantity: string) {
  await page.getByRole("button", { name: "Add " + name }).click();
  await page.getByRole("textbox", { name: "Quantity for " + name }).fill(quantity);
}

const submitOrder = (page: Page) => page.getByRole("button", { name: "Submit Purchase Order" });

async function createOrder(page: Page) {
  await expect(submitOrder(page)).toBeEnabled();
  await submitOrder(page).click();
  await expect(page).toHaveURL(/\/customer\/orders\/PO-\d{4}-\d+$/);
  const number = page.url().split("/").pop()!;
  await expect(page.getByRole("heading", { name: "Order " + number })).toBeVisible();
  return number;
}

test("CRT-E01 — successful submission resets the form", async ({ page }) => {
  await signIn(page);
  await newOrder(page);
  await page.getByRole("radio", { name: /Jalan Nest/ }).check();
  await addProduct(page, rice, "2");
  await createOrder(page);
  await newOrder(page);
  await expect.soft(page.getByRole("textbox", { name: /Quantity for/ })).toHaveCount(0);
  await expect.soft(page.locator("form:visible dd").last()).toHaveText("MYR 0.00");
  await expect.soft(page.getByRole("radio", { name: /Primary/ })).toBeChecked();
  await expect.soft(page.getByRole("button", { name: /Submitting/ })).toHaveCount(0);
  await addProduct(page, oats, "3");
  await expect(submitOrder(page)).toBeEnabled();
});

test("CRT-E02 — consecutive purchase creation", async ({ page }) => {
  await signIn(page);
  await newOrder(page);
  await addProduct(page, rice, "2");
  const first = await createOrder(page);
  await newOrder(page);
  await addProduct(page, oats, "3");
  const second = await createOrder(page);
  expect(second).not.toBe(first);

  const client = new Client({ connectionString: databaseURL });
  await client.connect();
  try {
    const { rows } = await client.query(`
      SELECT "orderNumber", "customerNameSnapshot", "totalAmount", "productNameSnapshot", quantity, "lineTotal"
      FROM "Order" o JOIN "OrderItem" i ON i."orderId" = o.id
      WHERE "orderNumber" IN ($1, $2)
    `, [first, second]);
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(expect.arrayContaining([
      { orderNumber: first, customerNameSnapshot: "Fern & Finch Retail", totalAmount: "51.80",
        productNameSnapshot: rice, quantity: 2, lineTotal: "51.80" },
      { orderNumber: second, customerNameSnapshot: "Fern & Finch Retail", totalAmount: "38.40",
        productNameSnapshot: oats, quantity: 3, lineTotal: "38.40" },
    ]));
  } finally {
    await client.end();
  }
});

test("CRT-E03 — recoverable submission failure preserves form", async ({ page }) => {
  await signIn(page);
  await newOrder(page);
  const alternate = page.getByRole("radio", { name: /Jalan Nest/ });
  await alternate.check();
  await addProduct(page, rice, "2");
  await page.route("**/api/orders", route => route.request().method() === "POST"
    ? route.fulfill({ status: 400, json: {} }) : route.continue(), { times: 1 });
  await submitOrder(page).click();
  await expect(page.locator("form").getByRole("alert")).toContainText("Check your selected products, quantities and shipping address.");
  await expect(page.getByRole("textbox", { name: "Quantity for " + rice })).toHaveValue("2");
  await expect(alternate).toBeChecked();
  await createOrder(page);
});
