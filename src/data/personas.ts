import { ALL_COLUMN_KEYS, type ColumnKey } from './columns';

/**
 * Test personas and the access each one is EXPECTED to have.
 * This is the test oracle for every RBAC / RLS check: tests compare what the product
 * returns with this specification, never with what the product itself reports.
 * Demo credentials only; override with environment variables if pointed at another environment.
 */
export type PersonaKey = 'admin' | 'analyst' | 'viewer';

export interface Persona {
  key: PersonaKey;
  username: string;
  password: string;
  name: string;
  email: string;
  /** Row-level security: the only region this persona may see; null = all regions. */
  region: 'EMEA' | 'APAC' | 'AMER' | null;
  expected: {
    columns: ColumnKey[];
    canExport: boolean;
    canCreateOrders: boolean;
    /** False = may create orders only in their own region (row-level security on writes). */
    canCreateInAnyRegion: boolean;
    isAdmin: boolean;
  };
}

const without = (...hidden: ColumnKey[]) => ALL_COLUMN_KEYS.filter((k) => !hidden.includes(k));

export const PERSONAS: Record<PersonaKey, Persona> = {
  admin: {
    key: 'admin',
    username: process.env.ADMIN_USER ?? 'admin',
    password: process.env.ADMIN_PASSWORD ?? 'Admin#2026',
    name: 'Ada Admin',
    email: 'admin@portal.test',
    region: null,
    expected: {
      columns: [...ALL_COLUMN_KEYS],
      canExport: true,
      canCreateOrders: true,
      canCreateInAnyRegion: true,
      isAdmin: true,
    },
  },
  analyst: {
    key: 'analyst',
    username: process.env.ANALYST_USER ?? 'emea.analyst',
    password: process.env.ANALYST_PASSWORD ?? 'Analyst#2026',
    name: 'Elif Analyst',
    email: 'elif@portal.test',
    region: 'EMEA',
    expected: {
      columns: without('margin'),
      canExport: true,
      canCreateOrders: true,
      canCreateInAnyRegion: false,
      isAdmin: false,
    },
  },
  viewer: {
    key: 'viewer',
    username: process.env.VIEWER_USER ?? 'apac.viewer',
    password: process.env.VIEWER_PASSWORD ?? 'Viewer#2026',
    name: 'Kenji Viewer',
    email: 'kenji@portal.test',
    region: 'APAC',
    expected: {
      columns: without('margin', 'unitPrice'),
      canExport: false,
      canCreateOrders: false,
      canCreateInAnyRegion: false,
      isAdmin: false,
    },
  },
};

export const ALL_PERSONAS = Object.values(PERSONAS);
export const storageStateOf = (key: PersonaKey) => `.auth/${key}.json`;
