/** Column catalogue of the Sales Orders report (keys and labels as the product shows them). */
export const COLUMNS = {
  orderId: 'Order ID',
  orderDate: 'Order Date',
  region: 'Region',
  country: 'Country',
  customer: 'Customer',
  category: 'Category',
  product: 'Product',
  quantity: 'Quantity',
  unitPrice: 'Unit Price',
  amount: 'Amount',
  margin: 'Margin %',
  salesRep: 'Sales Rep',
  status: 'Status',
} as const;

export type ColumnKey = keyof typeof COLUMNS;
export const ALL_COLUMN_KEYS = Object.keys(COLUMNS) as ColumnKey[];
export const labelsOf = (keys: readonly ColumnKey[]): string[] => keys.map((k) => COLUMNS[k]);

export const STATUSES = ['Open', 'Shipped', 'Invoiced', 'Cancelled'] as const;
export const REPORT_ID = 'sales-orders';
