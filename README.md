# Reporting Portal — Playwright E2E & API Test Automation

![e2e](https://github.com/Salu-mov/reporting-portal-playwright/actions/workflows/e2e.yml/badge.svg)

A test automation framework in **Playwright + TypeScript** for a role-based reporting portal: data grid, row-level security,
column permissions, CSV/XLSX export and order entry with validation rules.

The system under test is a small demo app included in this repo (`app/`), seeded with **synthetic data only**.
It is modelled on the kind of enterprise reporting platform where the expensive bugs are not "the button is broken" but
_"a regional user can see another region's rows"_, _"the export drops a column the grid shows"_ or
_"sorting works, filtering works, but sorting then filtering fails"_. The suite is built to catch exactly those.

---

## What the suite covers

| Area | Layer | What is verified |
| --- | --- | --- |
| Authentication | API, UI | Login per persona, generic error on bad credentials, 401 on every protected endpoint, session revoked on sign-out |
| **Column permissions (RBAC)** | API, UI | Each role sees exactly its columns in metadata, row payloads, exports and the grid; filtering/sorting on a hidden column returns **403**, not an empty 200 |
| **Row-level security** | API | A regional user gets all and only their region's rows across **every page**, cross-checked against the admin's unrestricted data; cannot widen scope through filters; export applies the same row filter |
| Data grid | UI vs API | Sorting, filtering, paging and page size compared **against the API as an independent oracle**; Turkish-locale search (`şahin` → `Şahin Gıda`); empty state |
| Export | UI | Downloads are **opened and parsed**: headers, row count, values of the first row, region/status filters, file name, XLSX number formats (`#,##0.00`) and numeric cell types |
| Order entry | API, UI | Boundary-value tables for quantity, unit price and order date, dependent-field checks (country ↔ region, product ↔ category), all errors reported at once, **row-level security on writes**, delete ownership, server-side amount calculation, and a UI journey from a validation error to the grid and the CSV |
| Regression pack | UI vs API | Sort + filter + clear-filter combinations — a defect class that single-action tests miss |
| Resilience | UI | Injected 500 → error banner → Retry recovers; slow responses leave no stale rows; expired session → sign-in |
| Accessibility | UI | axe-core WCAG 2.1 AA scan of sign-in, grid and dialog; serious/critical violations fail the run |
| Permission changes | UI + API | Admin removes a column from a role in the UI → effect verified for that role on every surface, then restored |

**100 tests** (51 API, 29 UI, 16 state-changing, 4 setup) · runs in ~25 s locally · Chromium, Firefox and WebKit in CI.

## Design decisions

- **The spec is the oracle, not the product.** `src/data/personas.ts` defines what each role _should_ see; tests compare the
  product against it. Grid tests compare the UI against the API for the same query, so a UI bug and a backend bug cannot
  cancel each other out.
- **Layered framework:** typed `ApiClient` → page objects and reusable component objects (`DataTable`, `OrderDialog`)
  → custom fixtures (`apiAs(persona)`, `cleanup`) → specs that read like test cases.
- **Data-driven RBAC matrix:** one loop over personas generates the permission tests for every role, so adding a role
  means adding one entry to the spec, not new tests.
- **Fast, isolated auth:** a setup project signs in once per persona (admin through the real login form, the others through
  the API) and saves `storageState`; tests start already signed in.
- **Test isolation:** every test that creates data registers its clean-up; tests that change shared state (role
  permissions, new orders) run in a separate `mutating` project **after** all read-only projects, one file at a time,
  and restore the state. Negative tests that can never change data stay in the fast parallel API project.
- **No sleeps.** Waits are tied to the network response that the action triggers (`DataTable.waitForLoad`).
- **Tags** (`@smoke`, `@regression`, `@rbac`, `@api`, `@a11y`) for selective runs; traces, screenshots and videos are kept on
  failure; JUnit output for CI dashboards.

## Bugs the suite found while it was being built

Writing the tests against the demo app surfaced two real defects, both now fixed and covered:

1. **Error banner could never be hidden.** The banner's CSS `display: flex` overrode the HTML `hidden` attribute, so after a
   successful Retry the error stayed on screen. Caught by `resilience.spec.ts` and `sort-then-filter.spec.ts`.
2. **Session confusion between cookie and token.** The server preferred the browser cookie over an explicit
   `Authorization` header, so a request sent with one user's token could run as another user if a cookie was present —
   an access-control bug. Caught by `role-permissions.spec.ts`; the server now gives the header precedence and the API
   client always starts from an empty storage state.

## Project structure

```
app/                     demo system under test (Express + vanilla JS, in-memory, synthetic data)
src/
  api/ApiClient.ts       typed REST client per persona + test-only reset hook
  config/env.ts          base URL and environment settings
  data/                  column catalogue, persona permission spec (test oracle), order builder + boundary tables
  fixtures/test.ts       custom fixtures: page objects, apiAs(persona), cleanup
  pages/                 page objects; components/ holds DataTable and OrderDialog
  utils/files.ts         CSV (RFC 4180) and XLSX parsers for export verification
tests/
  setup/                 state reset + one signed-in session per persona
  api/                   auth, RBAC columns, RLS, order validation
  ui/                    login, grid, RBAC, export, resilience, accessibility
  regression/            sort + filter combinations
  mutating/              state-changing tests (role permissions, order entry), run last
.github/workflows/       lint, typecheck, test matrix across 3 browsers, reports as artifacts
```

## Running it

Requires Node.js 20+.

```bash
npm ci
npx playwright install chromium     # add firefox webkit for cross-browser runs

npm test                 # everything (starts the demo app automatically)
npm run test:smoke       # @smoke subset
npm run test:api         # API layer only
npm run test:ui          # UI layer in Chromium
npm run test:all-browsers
npm run report           # open the last HTML report

npm run lint && npm run typecheck
npm run app              # run the demo app on http://localhost:3100 to explore it
```

Demo accounts: `admin / Admin#2026`, `emea.analyst / Analyst#2026`, `apac.viewer / Viewer#2026`.
To point the suite at another environment, copy `.env.example` and set `BASE_URL` and the credentials.

## Personas

| Persona | Rows | Hidden columns | Export | Create orders | Create in any region | Admin |
| --- | --- | --- | --- | --- | --- | --- |
| admin | all regions | — | ✓ | ✓ | ✓ | ✓ |
| emea.analyst | EMEA only | Margin % | ✓ | ✓ | — | — |
| apac.viewer | APAC only | Margin %, Unit Price | — | — | — | — |
