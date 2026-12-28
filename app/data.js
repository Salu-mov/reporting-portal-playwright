'use strict';
/**
 * Synthetic, deterministic data for the demo reporting portal.
 * No real customer data is used anywhere in this repository.
 */

function mulberry32(seed) {
  let a = seed;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const REGIONS = {
  EMEA: ['Germany', 'France', 'Türkiye', 'Spain', 'Netherlands'],
  APAC: ['Japan', 'Australia', 'Singapore', 'India'],
  AMER: ['United States', 'Canada', 'Brazil', 'Mexico'],
};
const CATEGORIES = {
  Hardware: ['Laptop', 'Monitor', 'Docking Station', 'Keyboard'],
  Software: ['Analytics Suite', 'Security Pack', 'Office Bundle'],
  Services: ['Onboarding', 'Premium Support', 'Training Day'],
};
const CUSTOMERS = [
  'Northwind Traders', 'Contoso Ltd', 'Fabrikam Inc', 'Adventure Works', 'Tailspin Toys',
  'Wide World Importers', 'Litware Inc', 'Proseware', 'Alpine Ski House', 'Blue Yonder Airlines',
  'Coho Winery', 'Margie Travel', 'Lucerne Publishing', 'Woodgrove Bank', 'Şahin Gıda',
];
const STATUSES = ['Open', 'Shipped', 'Invoiced', 'Cancelled'];
const REPS = ['A. Yılmaz', 'B. Chen', 'C. Müller', 'D. Silva', 'E. Tanaka', 'F. Dubois'];

const COLUMNS = [
  { key: 'orderId', label: 'Order ID', type: 'number' },
  { key: 'orderDate', label: 'Order Date', type: 'date' },
  { key: 'region', label: 'Region', type: 'text' },
  { key: 'country', label: 'Country', type: 'text' },
  { key: 'customer', label: 'Customer', type: 'text' },
  { key: 'category', label: 'Category', type: 'text' },
  { key: 'product', label: 'Product', type: 'text' },
  { key: 'quantity', label: 'Quantity', type: 'number' },
  { key: 'unitPrice', label: 'Unit Price', type: 'number' },
  { key: 'amount', label: 'Amount', type: 'number' },
  { key: 'margin', label: 'Margin %', type: 'number' },
  { key: 'salesRep', label: 'Sales Rep', type: 'text' },
  { key: 'status', label: 'Status', type: 'text' },
];

function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

function generateOrders(count = 600, seed = 20261228) {
  const rand = mulberry32(seed);
  const start = Date.UTC(2025, 0, 1);
  const rows = [];
  for (let i = 0; i < count; i += 1) {
    const region = pick(rand, Object.keys(REGIONS));
    const category = pick(rand, Object.keys(CATEGORIES));
    const quantity = 1 + Math.floor(rand() * 40);
    const unitPrice = Math.round((50 + rand() * 1950) * 100) / 100;
    const day = new Date(start + Math.floor(rand() * 700) * 86400000);
    rows.push({
      orderId: 100000 + i,
      orderDate: day.toISOString().slice(0, 10),
      region,
      country: pick(rand, REGIONS[region]),
      customer: pick(rand, CUSTOMERS),
      category,
      product: pick(rand, CATEGORIES[category]),
      quantity,
      unitPrice,
      amount: Math.round(quantity * unitPrice * 100) / 100,
      margin: Math.round((5 + rand() * 40) * 10) / 10,
      salesRep: pick(rand, REPS),
      status: pick(rand, STATUSES),
    });
  }
  return rows;
}

const CATALOG = { regions: REGIONS, categories: CATEGORIES };

module.exports = { COLUMNS, CATALOG, generateOrders };
