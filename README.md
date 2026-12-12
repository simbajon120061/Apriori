# RetailIQ — Apriori-Based Retail Product Recommendation & Decision Support System

RetailIQ is an interactive, client-side business analytics web application built with React, TypeScript, Tailwind CSS, and Chart.js. It applies the unsupervised **Apriori association rule mining algorithm** to retail transaction logs to uncover co-purchasing patterns, evaluate product relationships using **Support**, **Confidence**, and **Lift**, and translate statistical findings into actionable retail merchandising and cross-sell recommendations.

---

## Business Framing & Methodology

- **Target Decision Maker:** Retail merchandising managers and e-commerce category planners deciding which products to bundle, cross-sell at checkout, or prioritize in store promotions.
- **Core Business Question:** *Which product combinations co-occur significantly above independent chance so they can be promoted together to increase average basket size?*
- **Assigned Unsupervised Model:** Apriori frequent itemset mining and association rule generation (`mlxtend`-compatible logic running directly in the browser).
- **Unit of Observation:** Each `InvoiceNo` is treated as a transaction basket (`TransactionBasket`), binary-encoded (`1` / `0`) across unique cleaned product `Description` values.
- **Unsupervised Setup:** No supervised class labels or target outcome variables are used during model fitting. Rules are evaluated using:
  - **Support** (`P(A ∩ B)`): Share of all baskets containing both antecedent `A` and consequent `B`.
  - **Confidence** (`P(B | A)`): Probability that a basket containing `A` also includes `B`.
  - **Lift** (`Confidence / Support(B)`): Strength of association relative to independent chance (`Lift > 1.0` indicates positive co-purchase affinity).
  - **Leverage & Conviction**: Additional secondary strength checks exposed in the workbench inspector.

---

## Dataset & Cleaning Pipeline

RetailIQ initializes with a deterministic **6,000-record** synthetic dataset matching the **Kaggle Online Retail Business Dataset (Umerkk12 schema)** with 8 transaction attributes:

| Column | Role | Cleaning / Validation Rule |
| :--- | :--- | :--- |
| `InvoiceNo` | Transaction / basket key | Required; credit/cancellation invoices starting with `C` are excluded |
| `StockCode` | Product SKU | Preserved for auditability |
| `Description` | Item identifier | Required; whitespace-normalized and filtered against empty values |
| `Quantity` | Units purchased | Must be strictly positive (`> 0`) |
| `InvoiceDate` | Timestamp | Used for reporting observation date range |
| `UnitPrice` | Unit price | Must be strictly positive (`> 0`) |
| `CustomerID` | Customer reference | Optional; missing IDs flagged in audit summary |
| `Country` | Market / region filter | Used for market slicing in the overview dashboard |

Default baseline run (`minSupport = 0.03`, `minConfidence = 0.40`, `minLift = 1.2`, `maxLen = 3`) produces **5,819 valid rows** grouped into **1,513 unique transaction baskets** (with **181 invalid/canceled rows** automatically audited and excluded).

---

## Application Views

1. **Overview (`OverviewView`)**
   - Decision framing, data source summary, and unsupervised preparation notes.
   - Interactive filters for **Country / Market**, **Basket Type** (all vs. multi-item baskets), and **Product Focus**, including empty-state recovery when no records match.
   - 4 KPI cards with explicit units and observation periods, 3 labeled Chart.js visualizations (Top 10 Most Frequent Products, Single-Item vs. Multi-Item Basket Comparison, Top Co-Purchased Rules by Lift), Support/Confidence/Lift summary table, quantified actionable retail insights, and data cleaning audit log.
2. **Apriori Workbench (`AprioriWorkbenchView`)**
   - Explicit model fitting controls (`min_support`, `min_confidence`, `min_lift`, `max_len`) with quick presets and tracked `Model Run #` execution state.
   - Interactive **Support vs. Confidence vs. Lift** bubble chart with rule inspection panel.
   - Unsupervised evaluation checks, model sensitivity guidance, and known Apriori limitations.
   - Sortable, searchable **Association Rules** and **Frequent Itemsets** tables with CSV export.
3. **Recommender (`RecommenderView`)**
   - Interactive customer shopping basket simulator with prebuilt retail scenarios and full catalog search.
   - Real-time ranked Apriori add-on recommendations displaying `Support`, `Confidence`, `Lift`, and a confidence-ranking Chart.js bar chart.
4. **Dataset & Audit (`DatasetValidationView`)**
   - Drag-and-drop custom `.csv` upload with RFC-4180 parsing and flexible header matching.
   - Built-in **Test Invalid CSV** action demonstrating schema validation errors alongside actionable recovery guidance (`Load Valid 500-Row CSV`).
   - Binary basket matrix (`1`/`0`) preview, excluded invalid rows audit log, sample CSV exports, Python `mlxtend` verification script, and downloadable **Google Colab notebook (`RetailIQ_Apriori_Verification.ipynb`)**.

---

## Tech Stack

- **Frontend Framework:** React 19, TypeScript, Vite 8
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Visualizations:** Chart.js 4 (`chart.js`)
- **Icons:** Lucide React (`lucide-react`)

---

## Getting Started

### Prerequisites
- Node.js 18+ and npm

### Install & Run Locally
```bash
npm install
npm run dev
```
The development server runs at `http://localhost:3000`.

### Type Check & Production Build
```bash
npm run lint     # Runs TypeScript compiler check (tsc --noEmit)
npm run build    # Outputs static production bundle to dist/
npm run preview  # Previews the built dist/ bundle locally
```

---

## Deploying as a Static Website / Embedding in Google Sites

Because RetailIQ runs Apriori mining and CSV parsing entirely in the browser, `npm run build` produces a self-contained static bundle inside `dist/` with no backend required:

1. Run `npm run build`.
2. Deploy the `dist/` folder to any free static host (GitHub Pages, Cloudflare Pages, Netlify Drop, or Vercel).
3. To display inside **Google Sites**, go to **Insert → Embed → By URL**, paste your deployed HTTPS URL, and select **Whole page**.

---

## Project Structure

```text
├── index.html                           # HTML entry point & Google Fonts setup
├── metadata.json                        # App title & description metadata
├── package.json                         # Scripts and dependencies
├── vite.config.ts                       # Vite configuration
└── src/
    ├── App.tsx                          # App shell, navigation tabs, model run state
    ├── index.css                        # Tailwind CSS v4 imports & theme tokens
    ├── main.tsx                         # React DOM root mount
    ├── types/
    │   └── retail.ts                    # Shared TypeScript interfaces
    ├── data/
    │   └── onlineRetailDataset.ts       # 6,000-row deterministic retail generator & CSV serializer
    ├── lib/
    │   ├── apriori.ts                   # Data cleaning, binary grouping, Apriori & recommender engine
    │   └── csvParser.ts                 # RFC-4180 CSV parser & schema validation
    └── components/
        ├── ChartCanvas.tsx              # Reusable Chart.js wrapper
        ├── OverviewView.tsx             # Executive overview, KPIs, 3 charts & insights
        ├── AprioriWorkbenchView.tsx     # Hyperparameter fitting, bubble plot & rule explorer
        ├── RecommenderView.tsx          # Interactive basket simulator & recommendation engine
        └── DatasetValidationView.tsx    # CSV upload, audit logs & Colab .ipynb export
```
