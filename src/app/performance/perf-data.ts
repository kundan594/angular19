// Shared fake data for the performance demos.

export interface PUser { id: number; name: string; dept: string; }
export interface POrder {
  id: number; userId: number; product: string; total: number;
  status: 'open' | 'shipped' | 'closed';
}

const DEPTS = ['Engineering', 'Sales', 'HR', 'Finance', 'Support'];
const PRODUCTS = ['Laptop', 'Mouse', 'Keyboard', 'Monitor', 'Headset', 'Desk', 'Chair'];
const STATUSES = ['open', 'shipped', 'closed'] as const;

export function makeUsers(n: number): PUser[] {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1, name: `User_${i + 1}`, dept: DEPTS[i % DEPTS.length],
  }));
}

// userId is spread across the WHOLE user range (7919 is prime) so that
// Array.find() has to scan far into the array — on average n/2 comparisons.
export function makeOrders(n: number, userCount: number): POrder[] {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    userId: ((i * 7919) % userCount) + 1,
    product: PRODUCTS[i % PRODUCTS.length],
    total: (i % 950) + 50,
    status: STATUSES[i % 3],
  }));
}
