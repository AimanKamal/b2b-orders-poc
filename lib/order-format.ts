const integer = new Intl.NumberFormat("en-MY", { useGrouping: true });

export function money(amount: string) {
  const [whole, fraction = ""] = amount.split(".");
  return `MYR ${integer.format(BigInt(whole))}.${fraction.padEnd(2, "0")}`;
}

// Tracking renders only after MockSessionGuard hydrates. Use the browser's
// default IANA zone for both the calendar date and clock time.
const viewerTime = new Intl.DateTimeFormat("en-GB", {
  year: "numeric", month: "short", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});

export function timestamp(value: string) {
  return viewerTime.format(new Date(value));
}
