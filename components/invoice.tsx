import { Document, Page, Text, View, pdf } from "@react-pdf/renderer";
import supplier from "@/data/supplier.json";
import { readAccount } from "@/lib/mock-session";
import { orderDetails } from "@/lib/mock-orders";
import { invoiceEligible } from "@/lib/order-lifecycle";
import { money } from "@/lib/order-format";
import { orderDate } from "@/lib/order-list";

function Row({ cells, header = false }: { cells: string[]; header?: boolean }) {
  return (
    <View wrap={false} style={{ flexDirection: "row", paddingVertical: 10, paddingHorizontal: 6,
      backgroundColor: header ? "#e5f4f2" : "white", borderBottom: "1 solid #dce5eb",
      fontFamily: header ? "Helvetica-Bold" : "Helvetica" }}>
      {cells.map((value, i) => (
        <Text key={i} style={{ width: ["36%", "22%", "16%", "26%"][i], textAlign: i ? "right" : "left" }}>
          {value}
        </Text>
      ))}
    </View>
  );
}

export async function downloadInvoice(number: string) {
  const account = readAccount();
  const order = orderDetails(account, number);
  if (account?.role !== "CUSTOMER" || !order || order.unavailable ||
      order.supplierId !== supplier.id || !invoiceEligible(order.status)) {
    throw new Error("Invoice unavailable. Refresh and check your order status.");
  }
  const accepted = order.history.find(event => event.status === "ACCEPTED");
  if (!accepted) throw new Error("Cannot issue invoice. The acceptance date is missing from order history.");
  const invoice = order.orderNumber.replace(/^PO-/, "INV-");
  const blob = await pdf(
    <Document title={invoice}>
      <Page size="A4" style={{ padding: 42, fontSize: 10, color: "#142a40", lineHeight: 1.5 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 22 }}>
          <View style={{ width: "53%" }}>
            <Text style={{ fontSize: 26, lineHeight: 1.25, marginBottom: 6, fontFamily: "Helvetica-Bold", color: "#006b64" }}>Invoice</Text>
            <Text style={{ fontSize: 11, lineHeight: 1.4 }}>{supplier.name}</Text>
          </View>
          <View style={{ width: "47%", textAlign: "right" }}>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>{invoice}</Text>
            <Text>Purchase order   {order.orderNumber}</Text>
            <Text>Issued   {orderDate(accepted.createdAt)} (MYT)</Text>
          </View>
        </View>
        <Text style={{ fontFamily: "Helvetica-Bold" }}>Ship to</Text>
        <Text>{order.customerNameSnapshot}</Text>
        <Text style={{ marginBottom: 24 }}>{order.shippingAddressSnapshot}</Text>
        <Row header cells={["Product", "Unit price", "Quantity", "Line total"]} />
        {order.items.map(item => <Row key={item.id} cells={[item.productNameSnapshot,
          money(item.unitPriceSnapshot), String(item.quantity), money(item.lineTotal)]} />)}
        <Text wrap={false} style={{ textAlign: "right", marginTop: 16, fontFamily: "Helvetica-Bold", fontSize: 13 }}>
          Grand total   {money(order.totalAmount)}
        </Text>
        <Text fixed style={{ position: "absolute", bottom: 22, right: 42, fontSize: 9 }}
          render={({ pageNumber, totalPages }) => `${invoice}   ·   ${pageNumber} / ${totalPages}`} />
      </Page>
    </Document>
  ).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = invoice + ".pdf";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
