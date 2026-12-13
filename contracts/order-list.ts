import type { OrderStatus } from "./domain";

export type OrderRow = {
  id: string;
  orderNumber: string;
  customerName: string;
  createdAt: string;
  totalQuantity: number;
  totalAmount: string;
  status: OrderStatus;
};

export type OrderQuery = {
  q: string;
  status?: OrderStatus;
  start: string;
  end: string;
  page: number;
};

export type OrderPage = {
  rows: OrderRow[];
  total: number;
  page: number;
  totalPages: number;
};
