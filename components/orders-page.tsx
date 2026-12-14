"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type Ref, Suspense, useCallback, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { SessionGuard } from "@/components/session-guard";
import { OrderTable } from "@/components/order-table";
import { statusLabel } from "@/components/order-status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { orderStatusSchema } from "@/contracts/domain";
import type { Role } from "@/contracts/domain";
import { homeRoutes } from "@/lib/navigation";
import type { OrderPage } from "@/contracts/order-list";
import { json, useResource } from "@/lib/use-resource";
import { readQuery } from "@/lib/order-list";

const field = "mt-1 block h-10 w-full min-w-0 rounded-lg border border-input bg-card px-2 font-normal";

export function OrdersPage({ role }: { role: Role }) {
  return (
    <SessionGuard role={role}>
      <Suspense fallback={<p>Loading orders…</p>}>
        <Orders role={role} />
      </Suspense>
    </SessionGuard>
  );
}

type DateField = "start" | "end";

function navigate(params: URLSearchParams) {
  const search = params.toString();
  if (search !== window.location.search.slice(1)) {
    window.history.pushState(null, "", search ? `?${search}` : window.location.pathname);
  }
}

// Merge with the current URL even if another filter changed during the debounce.
function updateFilters(changes: Partial<Record<"q" | "status" | DateField, string>>) {
  const params = new URLSearchParams(window.location.search);
  let changed = false;
  for (const [key, value] of Object.entries(changes)) {
    if ((params.get(key) ?? "") === value) continue;
    changed = true;
    if (value) params.set(key, value);
    else params.delete(key);
  }
  if (changed) {
    params.delete("page");
    navigate(params);
  }
}

function OrderFilters({ supplier, ref }: { supplier: boolean; ref: Ref<() => void> }) {
  const timer = useRef<number | undefined>(undefined);
  const params = useSearchParams();
  const query = readQuery(params);
  const [errors, setErrors] = useState<Partial<Record<DateField, string>>>({});
  const search = useRef<HTMLInputElement>(null);
  const from = useRef<HTMLInputElement>(null);
  const to = useRef<HTMLInputElement>(null);

  const cancelSearch = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }, []);
  useImperativeHandle(ref, () => cancelSearch, [cancelSearch]);

  const restoreInputs = useCallback((params: URLSearchParams) => {
    cancelSearch();
    const restored = readQuery(params);
    setErrors({});
    if (search.current) search.current.value = restored.q;
    if (from.current) from.current.value = restored.start;
    if (to.current) to.current.value = restored.end;
  }, [cancelSearch]);

  useLayoutEffect(() => {
    function restore() {
      restoreInputs(new URLSearchParams(window.location.search));
    }
    window.addEventListener("popstate", restore);
    return () => {
      cancelSearch();
      window.removeEventListener("popstate", restore);
    };
  }, [restoreInputs, cancelSearch]);

  // Also follow same-route links without clobbering an in-progress edit.
  useLayoutEffect(() => {
    if (search.current && timer.current === undefined) search.current.value = query.q;
  }, [query.q]);

  useLayoutEffect(() => {
    if (from.current && from.current.value !== query.start) from.current.value = query.start;
    if (to.current && to.current.value !== query.end) to.current.value = query.end;
  }, [query.start, query.end]);

  function changeSearch(value: string) {
    cancelSearch();
    const path = window.location.pathname;
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (window.location.pathname === path) updateFilters({ q: value.trim() });
    }, 400);
  }

  function changeDate(changed: DateField) {
    const start = from.current!;
    const end = to.current!;
    const next: typeof errors = {};
    for (const [name, input] of [["start", start], ["end", end]] as const) {
      if (input.validity.badInput || (input.value && input.value.length !== 10)) {
        next[name] = "Enter a valid date.";
      }
    }
    if (!next.start && !next.end && start.value && end.value && start.value > end.value) {
      next[changed] = changed === "start"
        ? "From must be on or before To."
        : "To must be on or after From.";
    }
    setErrors(next);
    if (!next.start && !next.end) updateFilters({ start: start.value, end: end.value });
  }

  return (
    <form noValidate onSubmit={(event) => event.preventDefault()}
      className="grid grid-cols-1 gap-4 rounded-lg border bg-card p-4 text-sm font-medium sm:grid-cols-2 xl:grid-cols-4">
      <label className="min-w-0">{supplier ? "Search order ID or customer name" : "Search order ID"}
        <input className={field} type="search" name="q" ref={search} defaultValue={query.q}
          onChange={(event) => changeSearch(event.target.value)} />
      </label>
      <label className="min-w-0">Status
        <select name="status" className={field} value={query.status ?? ""}
          onChange={(event) => updateFilters({ status: event.target.value })}>
          <option value="">All statuses</option>
          {orderStatusSchema.options.map((status) => (
            <option key={status} value={status}>{statusLabel(status)}</option>
          ))}
        </select>
      </label>
      {(["start", "end"] as const).map((name) => {
        const error = errors[name] || (params.get(name) && !query[name] ? "Invalid URL date ignored." : "");
        return (
          <div key={name} className="min-w-0">
            <label htmlFor={name}>{name === "start" ? "From" : "To"} (MYT)</label>
            <input id={name} ref={name === "start" ? from : to} className={field} type="date" name={name} defaultValue={query[name]}
              min={name === "end" ? query.start || undefined : undefined}
              max={name === "start" ? query.end || undefined : undefined}
              aria-invalid={!!error} aria-describedby={error ? name + "-error" : undefined}
              onInput={() => changeDate(name)} onBlur={(event) => { if (event.target.validity.badInput) changeDate(name); }} />
            {error && <p id={name + "-error"} role="alert" className="mt-1 text-destructive">{error}</p>}
          </div>
        );
      })}
      <Button type="button" size="lg" variant="outline" className="col-span-full justify-self-start"
        onClick={() => {
          restoreInputs(new URLSearchParams());
          navigate(new URLSearchParams());
        }}>Clear Filters</Button>
    </form>
  );
}

async function loadPage(...args: Parameters<typeof json>) {
  const [request, path, signal] = args;
  const result = await json<OrderPage>(...args);
  const filters = new URL(path, window.location.origin).searchParams;
  filters.delete("page");
  const empty = result.total === 0 && (!filters.size ||
    (await json<OrderPage>(request, "/api/orders", signal)).total === 0);
  return { result, empty };
}

function Orders({ role }: { role: Role }) {
  const supplier = role === "SUPPLIER";
  // A delayed pushState must not supersede an in-flight detail navigation.
  const cancelSearch = useRef<() => void>(null);
  const leaveList = () => cancelSearch.current?.();
  const params = useSearchParams();
  const { q, status, start, end, page } = readQuery(params);
  const query = new URLSearchParams();
  if (q.trim()) query.set("q", q.trim());
  if (status) query.set("status", status);
  if (start) query.set("start", start);
  if (end) query.set("end", end);
  if (page > 1) query.set("page", String(page));
  const { data, error, retry } = useResource("/api/orders?" + query, loadPage);
  const result = data?.result;
  const empty = data?.empty;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{supplier ? "Orders" : "My Orders"}</h1>
        {!supplier && <Link onNavigate={leaveList} href="/customer/orders/new" className={buttonVariants({ size: "lg" })}>New Order</Link>}
      </div>
      {!empty && <OrderFilters ref={cancelSearch} supplier={supplier} />}
      {error ? <p role="alert">Unable to load orders. <Button onClick={retry}>Retry</Button></p>
        : !result && <p role="status">Loading orders…</p>}
      {result && <OrderTable onNavigate={leaveList} result={result} columns={{ customerName: supplier }} detailsHref={row => `${homeRoutes[role]}/${row.orderNumber}`}
        actionLabel={supplier ? "View Details" : "Track Order"} onPageChange={(page) => {
          const next = new URLSearchParams(window.location.search);
          next.set("page", String(page));
          navigate(next);
        }} />}
      {result?.total === 0 && (
        <p className="rounded-lg border bg-card p-6">
          {empty ? supplier ? "No orders yet." : "No orders yet. Select New Order to create your first purchase order."
            : "No orders match these filters. Change your search or clear the filters."}
        </p>
      )}
    </div>
  );
}
