import type { Persona } from './personas';

export interface OrderInput {
  region?: 'EMEA' | 'APAC' | 'AMER';
  country: string;
  customer: string;
  category: 'Hardware' | 'Software' | 'Services';
  product: string;
  quantity: number | null;
  unitPrice: number | null;
  orderDate: string;
}

const COUNTRY_OF = { EMEA: 'Germany', APAC: 'Japan', AMER: 'Canada' } as const;

/** A unique customer name per call, so a test can always find exactly the order it created. */
export const uniqueCustomer = (tag = 'QA') =>
  `${tag} Test Customer ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

/** Builder for a valid order in the persona's own region; tests override only the field they are about. */
export const anOrder = (persona: Persona, overrides: Partial<OrderInput> = {}): OrderInput => {
  const region = overrides.region ?? persona.region ?? 'AMER';
  return {
    region,
    country: COUNTRY_OF[region],
    customer: uniqueCustomer(),
    category: 'Hardware',
    product: 'Monitor',
    quantity: 3,
    unitPrice: 249.9,
    orderDate: '2026-06-15',
    ...overrides,
  };
};

const isoDay = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

/**
 * Boundary-value tables for the order rules:
 * quantity is a whole number 1–500, unit price 0 < p ≤ 100,000 with at most 2 decimals,
 * order date is a real YYYY-MM-DD date between 2025-01-01 and today.
 */
export const BOUNDARIES = {
  quantity: {
    valid: [1, 2, 499, 500],
    invalid: [
      { value: 0, reason: 'one below the minimum' },
      { value: 501, reason: 'one above the maximum' },
      { value: -1, reason: 'negative' },
      { value: 2.5, reason: 'not a whole number' },
      { value: null, reason: 'empty' },
    ],
    message: 'whole number from 1 to 500',
  },
  unitPrice: {
    valid: [0.01, 99.99, 100000],
    invalid: [
      { value: 0, reason: 'zero', message: 'greater than 0' },
      { value: 100000.01, reason: 'just above the maximum', message: 'at most 100,000' },
      { value: 10.555, reason: 'three decimals', message: 'at most 2 decimals' },
      { value: null, reason: 'empty', message: 'greater than 0' },
    ],
  },
  orderDate: {
    valid: ['2025-01-01', isoDay(0)],
    invalid: [
      { value: '2024-12-31', reason: 'one day before the earliest date', message: 'cannot be before 2025-01-01' },
      { value: isoDay(1), reason: 'tomorrow', message: 'cannot be in the future' },
      { value: '2026-02-30', reason: 'a date that does not exist', message: 'real date' },
      { value: '15.06.2026', reason: 'wrong format', message: 'YYYY-MM-DD' },
      { value: '', reason: 'empty', message: 'YYYY-MM-DD' },
    ],
  },
} as const;
