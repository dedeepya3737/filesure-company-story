# Company Story — Financial & Filing Intelligence

A frontend-only React + TypeScript application that transforms raw company JSON filings into a clear, trustworthy, and auditable company story that a business owner, Chartered Accountant, or lawyer can understand within one minute.

> **Disclaimer:** This is an independent take-home showcase project inspired by [FileSure](https://filesure.in/)'s clean visual language. It is **not** the official FileSure website. The bundled sample company (`Tarangini Packaging Private Limited`) and every financial figure in `public/filings.json` are fictional.

---

## Problem Statement

Raw corporate filing exports often contain mixed date formats, inconsistent reporting units (`rupees`, `lakhs`, `crores`), exact duplicates, revised financial statements, out-of-order entries, missing reporting years, and suspicious values or chronology gaps. Presenting those records directly misleads decision-makers.

This application separates deterministic cleanup from human-judgment anomalies—normalizing safe format variations automatically while preserving original records and flagging unverified issues transparently.

---

## Features

- **4-Tab App Layout & Slide-Over Detail Drawer:** Organized cleanly into **Overview**, **Financials**, **Timeline**, and **Audit & Filings** tabs (with a live review-item count badge on `Audit & Filings`). Clicking any story chapter, timeline event, Data Quality card, or Filing Explorer row opens a right-side slide-over drawer (`Summary & Notes` and `Original JSON` with **Copy JSON**).
- **Company Overview & One-Minute Summary:** Dynamically generated narrative paragraph plus a calm, scannable 8-chapter business journey (`Founded` → `Early loss` → `Turned profitable` → `Capital raised` → `Setback / loss` → `Recovery` → `Check reported unit` → `Latest reported`), incorporation details, latest revenue/profit/margin KPIs, and prominent data caveats (amber highlights reserved strictly for verification items). Displays only facts supported by the dataset (never invents missing CIN, address, industry, or DINs).
- **Financial Performance (Indian FY, Apr–Mar):**
  - Interactive Recharts views: **Revenue & Profit / Loss**, dedicated **Profit / Loss** (isolated scale so small profits and negative years aren't overshadowed by revenue), and **Margin %** — with losses below zero, explicit blank gap for missing FYs, amber `!` warning pin on suspected unit mismatches, and **clickable bars/markers** that open the corresponding filing in the slide-over drawer.
  - Inline expandable transparency disclosure beneath the chart explaining `FY 2023–24` (`S1239`), including an unverified hypothetical crores comparison table that is **never** applied to main calculations or totals.
  - Full normalized INR data table with exact `en-IN` grouping, raw unit/value traceability, consecutive-only YoY growth (`Unavailable` across missing/conflicting years, `N/M` across sign flips or zero/negative bases), **amber caution flags for YoY percentages affected by an anomalous current or prior FY** (preserving mathematically exact figures), and separately labeled multi-year change.
- **Year-by-Year Timeline (by Calendar Year):** Interactive calendar-year pill filter (`All years`, `2016`–`2025` with amber dots on flagged years). Cards distinguish **`Filed:`** dates from **`Period: FY`** badges and open the slide-over drawer for full details and original JSON.
- **Data Quality & Transparency Panel:** 4-category summary tiles and a clean 2-column grid of audit cards (click any card to inspect the full explanation and jump to affected filings in the slide-over drawer), separating:
  1. **Errors & Processing Issues** (confirmed duplicates, date format mismatch, out-of-order array, invalid/malformed records)
  2. **Suspected Anomalies (Verify)** (plausible unit mismatch, potential loan chronology inconsistency, conflicting duplicate records, unknown forms, negative revenue)
  3. **Normal Schema & Data Variations** (valid `null` FY on corporate events, mixed reporting units, explicit `"Revised"` filing, partial opening FY, loss years, later filing pattern)
  4. **Missing Info & Coverage Limits** (missing FYs, missing Annual returns without compliance allegations, absent corporate metadata)
- **Filing Explorer:** Search across ID, form, director, lender, FY, and notes; filter by calendar year, filing type, or warnings/non-active records only; paginated (`10` / `25` / `50` per page) for large uploads; click any row to inspect original JSON in the slide-over drawer.
- **JSON Upload, Validation & Error Handling:** Upload alternative JSON datasets locally in the browser (10 MB limit) with safe error/empty states and a **Reset** button to restore the bundled dataset. Uploading any new JSON or clicking **Reset** closes the drawer and returns cleanly to the **Overview** tab.

---

## Technology Stack

- **React 19** + **Vite 6** + **TypeScript 5 (`strict: true`, `noUncheckedIndexedAccess: true`)**
- **Tailwind CSS v4**
- **Recharts 2** for interactive financial visualizations
- **Lucide React** for accessible icons paired with text status labels
- **Vitest 4** for automated unit testing

No backend, database, authentication, or paid/external AI API is required. All processing runs locally in the browser.

---

## System Architecture & Data Flow

Every dataset passes through a single pure orchestrator (`analyzeDataset` / `analyzeJsonText`) under `src/lib/`. Business logic is fully decoupled from React components.

```text
Raw JSON (/filings.json or uploaded file)
  -> validate.ts      Runtime structure & top-level shape validation
  -> normalize.ts     Strict ISO / DD/MM/YYYY date parsing & INR unit conversion
  -> deduplicate.ts   Exact duplicate suppression, conflict flagging & order check
  -> financials.ts    Revision handling, conflict exclusion, missing FY gaps, YoY & margins
  -> anomalies.ts     4-bucket taxonomy, dynamic unit-mismatch & loan chronology checks
  -> timeline.ts      Calendar-year chronological journey builder
  -> generateStory.ts Dynamic summary, highlights, caveats & milestones
  -> React UI         4-tab presentation + slide-over detail drawer & raw JSON inspection
```

### Folder Structure

```text
├── public/
│   └── filings.json               # Unmodified original dataset
├── filings.json                   # Preserved original download (identical SHA-256)
├── src/
│   ├── components/
│   │   ├── Badge.tsx
│   │   ├── CompanyOverview.tsx
│   │   ├── CompanyTimeline.tsx
│   │   ├── DataQualityPanel.tsx
│   │   ├── EmptyState.tsx
│   │   ├── ErrorState.tsx
│   │   ├── FilingDrawer.tsx
│   │   ├── FilingExplorer.tsx
│   │   ├── FinancialChart.tsx
│   │   ├── FinancialTable.tsx
│   │   └── Header.tsx
│   ├── hooks/
│   │   └── useFilingsData.ts      # Loads /filings.json, handles uploads & reset
│   ├── lib/
│   │   ├── analyze.ts
│   │   ├── anomalies.ts
│   │   ├── deduplicate.ts
│   │   ├── financials.ts
│   │   ├── generateStory.ts
│   │   ├── normalize.ts
│   │   ├── timeline.ts
│   │   └── validate.ts
│   ├── types/
│   │   └── filings.ts
│   ├── utils/
│   │   └── format.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── tests/
│   └── engine.test.ts             # Unit tests for original dataset & edge cases
├── ai-chats/                      # For original, unedited AI conversation exports
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vitest.config.ts
```

---

## Dataset Source & Integrity

- **Source URL:** https://careers.filesure.in/public/data/filings.json
- **SHA-256:** `BA2E47F2F4185975D3F34483F1397BAF8E0A6DB06C57D84D1BADDD862DADFF1C`
- **Size:** 19 raw records (3,164 bytes) across 8 filing types: `Incorporation`, `Accounts`, `Annual return`, `Share allotment`, `Loan registered`, `Loan repaid`, `Director joined`, `Director left`.

### Key Findings & Handling Decisions

| Finding | Category | Affected | Handling |
|---|---|---|---|
| Exact duplicate filing | Error | `S1081` (`FY 2018–19`) | Kept canonical ISO-dated row; suppressed duplicate copy from math and logged in audit trail |
| Mixed date format (`DD/MM/YYYY`) | Error | `S1081` (`"29/10/2019"`) | Normalized safely to `2019-10-29`; raw string preserved |
| Out-of-order JSON array | Error | `S1130`, `S1190` | Raw array sorted by ID; timeline auto-sorted by normalized `filed` date |
| Suspected unit mislabeling | Verify | `S1239` (`FY 2023–24`) | Retained as reported (`₹8.91 L` rev, `₹77,000` profit, `8.64%` margin); flagged with expandable hypothetical crores note |
| Potential loan chronology inconsistency | Verify | `S1102` & `S1190` | Retained at reported dates; notes missing unique loan/charge ID and that filing dates may differ from transaction dates |
| Revised statement | Variation | `S1166` → `S1171` (`FY 2021–22`) | Adopted valid `Revised` filing (`+₹10 L` rev, `-₹1.7 L` profit); retained `S1166` for auditability |
| Mixed financial units | Variation | `Accounts` filings | Normalized `rupees` / `lakhs` / `crores` internally to INR; raw units preserved |
| `financial_year: null` on corporate events | Variation | `S1001`, `S1077`, `S1102`, `S1130`, `S1131`, `S1190` | Valid schema usage for point-in-time events (not an error); grouped by calendar year of filing |
| Partial opening year & loss years | Variation | `S1014` (`FY 2016–17`), `S1129` (`FY 2019–20`) | Explicitly marked as losses and partial year; profit YoY marked `N/M` across sign flips |
| Missing `Accounts` year | Coverage | `FY 2020–21` | Explicit gap (never zero); `FY 2021–22` YoY shown as `Unavailable`, with `2-yr vs FY 2019–20 (+108.22%)` labeled separately |
| Limited `Annual return` coverage | Coverage | 6 of 9 FYs absent | Documented as export coverage limitation, **not** legal non-compliance |

### Verified Summary Metrics (Strictly As Reported)

- **FY 2024–25 Revenue:** `₹11,24,60,000` (`₹11.25 Cr`)
- **FY 2024–25 Net Profit:** `₹1,02,30,000` (`₹1.02 Cr`, `9.10%` margin)
- **Cumulative Revenue (8 reported FYs):** `₹27,12,21,000` (`₹27.12 Cr`)
- **Cumulative Profit (8 reported FYs):** `₹1,83,47,000` (`₹1.83 Cr`)
- *Hypothetical note (unapplied):* If `S1239` were `crores` (`₹8.91 Cr` rev / `₹0.77 Cr` profit), cumulative revenue would be `₹35.94 Cr`, cumulative profit `₹2.60 Cr`, and FY 2023–24 / FY 2024–25 YoY revenue growth would be `+39.66%` / `+26.22%` with the exact same `8.64%` margin.

---

## Assumptions & Known Limitations

- **No unique loan identifier:** Matching `Loan registered` and `Loan repaid` by lender + amount is heuristic; two filings could theoretically relate to different facilities, and filing dates can differ from actual transaction dates.
- **No statutory deadline/extension data:** Filing lag differences (such as `S1129` filed in January 2021 vs. October for other initial filings) are noted factually with no legal compliance claims.
- **Share allotment split undisclosed:** `S1077` reports `15,000` shares raising `₹45,00,000` (implied `₹300/share`), without face value vs. securities premium breakdown, so paid-up share capital is not assumed to equal `₹46,00,000`.
- **Single-bundle Recharts build:** Vite emits an informational `>500 kB` chunk warning because Recharts is bundled in the main chunk.
- **Browser QA verified:** Tested with headless Google Chrome via `playwright-core` across `1440`, `1280`, `1024`, `768`, `390`, `375`, and `320px` viewports (zero page overflow, zero console/page errors). Verified all 4 tabs, slide-over drawer (`Summary & Notes`, `Original JSON`, `Escape` close), clickable chart `!` markers, and 15/15 live JSON upload stress checks (brand-new company, zero revenue, missing FY, unknown form, messy nulls/invalid dates/bad unit, conflicting duplicates, events-only, empty, malformed, and 1,000-record scale test, plus auto-reset to Overview on upload/reset). Desktop 8-column financial table fits with zero horizontal scroll at `1280px` and `1440px`.
- **Dependency audit:** `npm audit` reports **0 vulnerabilities** (`vitest` upgraded to `4.1.12` to resolve dev-only advisories).

---

## Local Setup & Commands

```bash
# Install dependencies
npm install

# Start local development server
npm run dev

# Run TypeScript strict check
npm run typecheck

# Run Vitest unit tests
npm test

# Build for production
npm run build

# Preview production build locally
npm run preview
```

---

## Deployment (Vercel + GitHub)

1. Push this repository to a **public GitHub repository** (including your unedited AI chat Markdown exports inside `ai-chats/`).
2. In **Vercel**, select **Add New → Project** and import the GitHub repository.
3. Vercel automatically detects Vite with:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. No environment variables, API keys, or backend services are needed.
5. Verify the deployed live URL serves `/filings.json`, charts, timeline, filters, and JSON upload properly.

