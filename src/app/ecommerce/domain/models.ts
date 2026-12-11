/**
 * Domain models for https://fakestoreapi.noksha.dev/api
 *
 * NOTE (real-life API quirks discovered while probing the backend):
 *  - list endpoints wrap rows in `{ data: [...] }`, single-resource endpoints do NOT
 *  - `/products` is paged (perPage 20, 30 total) and ignores `limit` / `category`
 *  - orders reference product ids (101, 102 …) that do not exist in `/products` (404)
 * These are exactly the "dirty data" problems RxJS has to absorb in production.
 */

export interface Product {
  _id: number;
  title: string;
  isNew: boolean;
  oldPrice: string;
  price: number;
  discountedPrice: number;
  description: string;
  category: string;
  type: string;
  stock: number;
  brand: string;
  size: string[];
  image: string;
  rating: number;
}

export interface Page<T> {
  data: T[];
  totalProducts: number;
  totalPages: number;
  currentPage: number;
  perPage: number;
}

export interface ListResponse<T> {
  data: T[];
}

export interface Category {
  _id: number;
  name: string;
  description: string;
  parentId: number | null;
}

export interface Review {
  _id: number;
  userId: number;
  productId: number;
  rating: number;
  comment: string;
  createdAt: string;
}

export type OrderStatus = 'Pending' | 'Processing' | 'Shipped' | 'Delivered';

export interface OrderItem {
  productId: number;
  name: string;
  quantity: number;
  price: number;
}

export interface Order {
  _id: number;
  userId: number;
  orderDate: string;
  status: OrderStatus;
  totalAmount: number;
  items: OrderItem[];
}

export interface Coupon {
  _id: number;
  code: string;
  discountType: 'Percentage' | 'Fixed';
  discountValue: number;
  minOrderAmount: number;
  expiryDate: string;
  status: 'Active' | 'Expired';
}

export interface User {
  _id: number;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: string;
  status: string;
}

/** A historic basket from `/cart`. Used to compute "frequently bought together". */
export interface HistoricCart {
  _id: number;
  userId: number;
  date: string;
  products: ReadonlyArray<{ productId: number; quantity: number }>;
}
