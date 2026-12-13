import { expect, test, type Page } from "@playwright/test";

const customers = ["Fern & Finch Retail", "Copper Cove Grocers", "Larch Lane Market"];
const customer = customers[1];
const supplier = "Blue Harbor Wholesale";

function companySelect(page: Page) {
  return page.getByRole("combobox", { name: "Company" });
}

async function expectIdentity(page: Page, role: "Customer" | "Supplier") {
  const sidebar = page.getByRole("complementary");
  const company = role === "Customer" ? customer : supplier;
  await expect(sidebar.getByText(company, { exact: true })).toBeVisible();
  await expect(sidebar.getByText(role, { exact: true })).toBeVisible();
}

async function signIn(page: Page, role: "Customer" | "Supplier") {
  await page.goto("/login");
  await page.getByRole("radio", { name: role }).check();
  await companySelect(page).selectOption({ label: role === "Customer" ? customer : supplier });
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(role === "Customer" ? "/customer/orders" : "/supplier/orders");
  await expectIdentity(page, role);
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
}

async function navigateCustomer(page: Page, name: "My Orders" | "New Order") {
  const nav = page.getByRole("navigation", { name: "Workspace" });
  const link = nav.getByRole("link", { name, exact: true });
  await link.click();
  await expect(page).toHaveURL(name === "My Orders" ? "/customer/orders" : "/customer/orders/new");
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(link).toHaveAttribute("aria-current", "page");
  const other = name === "My Orders" ? "New Order" : "My Orders";
  await expect(nav.getByRole("link", { name: other })).not.toHaveAttribute("aria-current", "page");
}

test("AUTH-01 — Unauthenticated redirection", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("heading", { name: "Demo sign-in" })).toBeVisible();
  await expect(companySelect(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
});

test("AUTH-02 — Customer account selection", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("radio", { name: "Customer" }).check();
  const companies = companySelect(page);
  await expect(companies.getByRole("option")).toHaveCount(3);
  for (const name of customers) {
    await expect(companies.getByRole("option", { name, exact: true })).toBeEnabled();
  }
  await expect(companies.getByRole("option", { name: supplier })).toHaveCount(0);
  await companies.selectOption({ label: customer });
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/customer/orders");
  await expectIdentity(page, "Customer");
});

test("AUTH-03 — Customer navigation", async ({ page }) => {
  await signIn(page, "Customer");
  await navigateCustomer(page, "New Order");
  await navigateCustomer(page, "My Orders");
});

test("AUTH-04 — Session persistence", async ({ page }) => {
  await signIn(page, "Customer");
  await navigateCustomer(page, "New Order");
  await page.reload();
  await expectIdentity(page, "Customer");
  await expect(page).toHaveURL("/customer/orders/new");
  await expect(page.getByRole("heading", { name: "New Order" })).toBeVisible();
});

test("AUTH-05 — Customer workspace restriction", async ({ page }) => {
  await signIn(page, "Customer");
  await page.goto("/supplier/orders");
  await expect(page).toHaveURL("/customer/orders");
  await expect(page.getByRole("heading", { name: "My Orders" })).toBeVisible();
  await expectIdentity(page, "Customer");
});

test("AUTH-06 — Sign-out and supplier login", async ({ page }) => {
  await signIn(page, "Customer");
  await signOut(page);
  await page.getByRole("radio", { name: "Supplier" }).check();
  await expect(companySelect(page).getByRole("option")).toHaveText([supplier]);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/supplier/orders");
  await expectIdentity(page, "Supplier");
  await expect(page.getByRole("link", { name: "Orders", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "My Orders" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "New Order" })).toHaveCount(0);
});

test("AUTH-07 — Supplier workspace restriction", async ({ page }) => {
  await signIn(page, "Supplier");
  await page.goto("/customer/orders");
  await expect(page).toHaveURL("/supplier/orders");
  await expect(page.getByRole("heading", { name: "Orders", exact: true })).toBeVisible();
  await expectIdentity(page, "Supplier");
});

test("AUTH-08 — Mobile usability", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "Customer");
  for (const name of ["New Order", "My Orders"] as const) {
    await navigateCustomer(page, name);
    await expect.poll(() => page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    })).toBeLessThanOrEqual(0);
    await expectIdentity(page, "Customer");
    await expect(page.getByRole("button", { name: "Sign out" })).toBeInViewport();
  }
  await signOut(page);
});

test("AUTH-09 — Keyboard accessibility", async ({ page }) => {
  await page.goto("/login");
  const customerRadio = page.getByRole("radio", { name: "Customer" });
  await expect(customerRadio).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(customerRadio).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Supplier" })).toBeChecked();
  await page.keyboard.press("ArrowLeft");
  await expect(customerRadio).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(companySelect(page)).toBeFocused();
  await page.keyboard.press("c");
  await expect(companySelect(page).getByRole("option", { selected: true })).toHaveText(customer);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Continue" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/customer/orders");
  await expectIdentity(page, "Customer");
});
