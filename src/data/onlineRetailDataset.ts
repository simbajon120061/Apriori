import { RawTransactionRow } from '../types/retail';

interface CatalogProduct {
  stockCode: string;
  description: string;
  unitPrice: number;
  baseWeight: number;
}

const CATALOG: CatalogProduct[] = [
  { stockCode: '85123A', description: 'WHITE HANGING HEART T-LIGHT HOLDER', unitPrice: 2.55, baseWeight: 12 },
  { stockCode: '22423', description: 'REGENCY CAKESTAND 3 TIER', unitPrice: 12.75, baseWeight: 10 },
  { stockCode: '85099B', description: 'JUMBO BAG RED RETROSPOT', unitPrice: 1.95, baseWeight: 11 },
  { stockCode: '47566', description: 'PARTY BUNTING', unitPrice: 4.95, baseWeight: 9 },
  { stockCode: '20725', description: 'LUNCH BAG RED RETROSPOT', unitPrice: 1.65, baseWeight: 9 },
  { stockCode: '84879', description: 'ASSORTED COLOUR BIRD ORNAMENT', unitPrice: 1.69, baseWeight: 8 },
  { stockCode: '22720', description: 'SET OF 3 CAKE TINS PANTRY DESIGN', unitPrice: 4.95, baseWeight: 8 },
  { stockCode: '21212', description: 'PACK OF 72 RETROSPOT CAKE CASES', unitPrice: 0.55, baseWeight: 8 },
  { stockCode: '22469', description: 'HEART OF WICKER SMALL', unitPrice: 1.65, baseWeight: 7 },
  { stockCode: '22386', description: 'JUMBO BAG PINK POLKADOT', unitPrice: 1.95, baseWeight: 7 },
  { stockCode: '22727', description: 'ALARM CLOCK BAKELIKE RED', unitPrice: 3.75, baseWeight: 6 },
  { stockCode: '22726', description: 'ALARM CLOCK BAKELIKE GREEN', unitPrice: 3.75, baseWeight: 6 },
  { stockCode: '22728', description: 'ALARM CLOCK BAKELIKE PINK', unitPrice: 3.75, baseWeight: 5 },
  { stockCode: '22699', description: 'ROSES REGENCY TEACUP AND SAUCER', unitPrice: 2.95, baseWeight: 7 },
  { stockCode: '22697', description: 'GREEN REGENCY TEACUP AND SAUCER', unitPrice: 2.95, baseWeight: 7 },
  { stockCode: '22698', description: 'PINK REGENCY TEACUP AND SAUCER', unitPrice: 2.95, baseWeight: 5 },
  { stockCode: '82482', description: 'WOODEN PICTURE FRAME WHITE FINISH', unitPrice: 2.55, baseWeight: 6 },
  { stockCode: '22086', description: "PAPER CHAIN KIT 50'S CHRISTMAS", unitPrice: 2.95, baseWeight: 6 },
  { stockCode: '21733', description: 'RED HANGING HEART T-LIGHT HOLDER', unitPrice: 2.95, baseWeight: 5 },
  { stockCode: '20727', description: 'LUNCH BAG BLACK SKULL.', unitPrice: 1.65, baseWeight: 6 },
  { stockCode: '20728', description: 'LUNCH BAG CARS BLUE', unitPrice: 1.65, baseWeight: 5 },
  { stockCode: '22382', description: 'LUNCH BAG SPACEBOY DESIGN', unitPrice: 1.65, baseWeight: 5 },
  { stockCode: '22384', description: 'LUNCH BAG PINK POLKADOT', unitPrice: 1.65, baseWeight: 5 },
  { stockCode: '22178', description: 'VICTORIAN GLASS HANGING T-LIGHT', unitPrice: 1.25, baseWeight: 5 },
  { stockCode: '22470', description: 'HEART OF WICKER LARGE', unitPrice: 2.95, baseWeight: 5 },
  { stockCode: '21931', description: 'JUMBO STORAGE BAG SUKI', unitPrice: 1.95, baseWeight: 5 },
  { stockCode: '22411', description: 'JUMBO SHOPPER VINTAGE RED PAISLEY', unitPrice: 1.95, baseWeight: 5 },
  { stockCode: '22960', description: 'JAM MAKING SET WITH JARS', unitPrice: 4.25, baseWeight: 5 },
  { stockCode: '22961', description: 'JAM MAKING SET PRINTED', unitPrice: 1.45, baseWeight: 5 },
  { stockCode: '22910', description: 'PAPER CHAIN KIT VINTAGE CHRISTMAS', unitPrice: 2.95, baseWeight: 4 },
  { stockCode: '22197', description: 'POPCORN HOLDER', unitPrice: 0.85, baseWeight: 5 },
  { stockCode: '23203', description: 'JUMBO BAG VINTAGE DOILY', unitPrice: 2.08, baseWeight: 4 },
  { stockCode: '23298', description: 'SPOTTY BUNTING', unitPrice: 4.95, baseWeight: 5 },
  { stockCode: '21175', description: 'GIN + TONIC DIET METAL SIGN', unitPrice: 2.55, baseWeight: 4 },
  { stockCode: '22138', description: 'BAKING SET 9 PIECE RETROSPOT', unitPrice: 4.95, baseWeight: 4 },
  { stockCode: '21977', description: 'PACK OF 60 PINK PAISLEY CAKE CASES', unitPrice: 0.55, baseWeight: 5 },
  { stockCode: '84991', description: '60 TEATIME FAIRY CAKE CASES', unitPrice: 0.55, baseWeight: 5 },
  { stockCode: '22993', description: 'SET OF 4 PANTRY JELLY MOULDS', unitPrice: 1.25, baseWeight: 4 },
  { stockCode: '23199', description: 'JUMBO BAG APPLES', unitPrice: 2.08, baseWeight: 4 },
  { stockCode: '22666', description: 'RECIPE BOX PANTRY YELLOW DESIGN', unitPrice: 2.95, baseWeight: 4 },
];

// Co-purchasing clusters modeled on classic Online Retail market basket patterns
const CO_PURCHASE_CLUSTERS: { probability: number; items: string[] }[] = [
  {
    probability: 0.16,
    items: [
      'GREEN REGENCY TEACUP AND SAUCER',
      'ROSES REGENCY TEACUP AND SAUCER',
      'PINK REGENCY TEACUP AND SAUCER',
      'REGENCY CAKESTAND 3 TIER',
    ],
  },
  {
    probability: 0.18,
    items: [
      'JUMBO BAG RED RETROSPOT',
      'JUMBO BAG PINK POLKADOT',
      'JUMBO STORAGE BAG SUKI',
      'JUMBO SHOPPER VINTAGE RED PAISLEY',
    ],
  },
  {
    probability: 0.15,
    items: [
      'LUNCH BAG RED RETROSPOT',
      'LUNCH BAG BLACK SKULL.',
      'LUNCH BAG CARS BLUE',
      'LUNCH BAG PINK POLKADOT',
      'LUNCH BAG SPACEBOY DESIGN',
    ],
  },
  {
    probability: 0.14,
    items: [
      'WHITE HANGING HEART T-LIGHT HOLDER',
      'RED HANGING HEART T-LIGHT HOLDER',
      'VICTORIAN GLASS HANGING T-LIGHT',
      'HEART OF WICKER SMALL',
      'HEART OF WICKER LARGE',
    ],
  },
  {
    probability: 0.12,
    items: [
      'ALARM CLOCK BAKELIKE RED',
      'ALARM CLOCK BAKELIKE GREEN',
      'ALARM CLOCK BAKELIKE PINK',
    ],
  },
  {
    probability: 0.14,
    items: [
      'SET OF 3 CAKE TINS PANTRY DESIGN',
      'PACK OF 72 RETROSPOT CAKE CASES',
      'PACK OF 60 PINK PAISLEY CAKE CASES',
      '60 TEATIME FAIRY CAKE CASES',
      'RECIPE BOX PANTRY YELLOW DESIGN',
      'BAKING SET 9 PIECE RETROSPOT',
    ],
  },
  {
    probability: 0.11,
    items: [
      'PARTY BUNTING',
      'SPOTTY BUNTING',
      "PAPER CHAIN KIT 50'S CHRISTMAS",
      'PAPER CHAIN KIT VINTAGE CHRISTMAS',
    ],
  },
  {
    probability: 0.1,
    items: [
      'JAM MAKING SET WITH JARS',
      'JAM MAKING SET PRINTED',
      'SET OF 4 PANTRY JELLY MOULDS',
    ],
  },
];

const COUNTRIES: { name: string; weight: number }[] = [
  { name: 'United Kingdom', weight: 84 },
  { name: 'Germany', weight: 4.5 },
  { name: 'France', weight: 4.0 },
  { name: 'EIRE', weight: 2.5 },
  { name: 'Spain', weight: 1.5 },
  { name: 'Netherlands', weight: 1.5 },
  { name: 'Belgium', weight: 1.0 },
  { name: 'Switzerland', weight: 1.0 },
];

// Deterministic Mulberry32 PRNG so the 6,000-row baseline dataset is 100% reproducible
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T extends { weight?: number; baseWeight?: number }>(
  items: T[],
  rng: () => number
): T {
  const total = items.reduce((sum, item) => sum + (item.weight ?? item.baseWeight ?? 1), 0);
  let target = rng() * total;
  for (const item of items) {
    target -= item.weight ?? item.baseWeight ?? 1;
    if (target <= 0) return item;
  }
  return items[items.length - 1];
}

function formatInvoiceDate(dayOffset: number, hour: number, minute: number): string {
  const start = new Date(Date.UTC(2011, 0, 4, hour, minute));
  start.setUTCDate(start.getUTCDate() + dayOffset);
  const m = start.getUTCMonth() + 1;
  const d = start.getUTCDate();
  const y = start.getUTCFullYear();
  const hh = String(start.getUTCHours()).padStart(2, '0');
  const mm = String(start.getUTCMinutes()).padStart(2, '0');
  return `${m}/${d}/${y} ${hh}:${mm}`;
}

let cachedDefaultRows: RawTransactionRow[] | null = null;

/**
 * Generates an exact 6,000-record Online Retail dataset mirroring the Umerkk12 Kaggle schema:
 * InvoiceNo, StockCode, Description, Quantity, InvoiceDate, UnitPrice, CustomerID, Country.
 * Includes ~4.5% realistic dirty records (canceled 'C' invoices, missing CustomerIDs,
 * non-positive quantities, invalid unit prices, and duplicate lines within invoices)
 * so the data validation pipeline performs authentic cleaning.
 */
export function getOnlineRetailSampleRows(): RawTransactionRow[] {
  if (cachedDefaultRows) {
    return cachedDefaultRows;
  }

  const rng = createRng(20260412);
  const catalogByDesc = new Map<string, CatalogProduct>(
    CATALOG.map((p) => [p.description, p])
  );

  const rows: RawTransactionRow[] = [];
  let invoiceSeq = 536365;
  let rowNumber = 1;

  while (rows.length < 6000) {
    invoiceSeq += 1;
    const country = pickWeighted(COUNTRIES, rng).name;
    const customerId = String(12347 + Math.floor(rng() * 580));
    const dayOffset = Math.floor(rng() * 320);
    const hour = 8 + Math.floor(rng() * 10);
    const minute = Math.floor(rng() * 60);
    const invoiceDate = formatInvoiceDate(dayOffset, hour, minute);

    // Inject ~2.2% canceled/return invoices ('C' prefix + negative quantity)
    const isCanceledInvoice = rng() < 0.022;
    const invoiceNo = isCanceledInvoice ? `C${invoiceSeq}` : String(invoiceSeq);

    if (isCanceledInvoice) {
      const itemCount = 1 + Math.floor(rng() * 2);
      for (let i = 0; i < itemCount && rows.length < 6000; i++) {
        const prod = pickWeighted(CATALOG, rng);
        rows.push({
          rowNumber: rowNumber++,
          InvoiceNo: invoiceNo,
          StockCode: prod.stockCode,
          Description: prod.description,
          Quantity: -(1 + Math.floor(rng() * 6)),
          InvoiceDate: invoiceDate,
          UnitPrice: prod.unitPrice,
          CustomerID: customerId,
          Country: country,
        });
      }
      continue;
    }

    // Build an authentic market basket using co-purchase clusters + background items
    const basketItems: CatalogProduct[] = [];
    const seen = new Set<string>();

    const clusterRoll = rng();
    let cumulative = 0;
    let selectedCluster: string[] | null = null;
    for (const cluster of CO_PURCHASE_CLUSTERS) {
      cumulative += cluster.probability;
      if (clusterRoll <= cumulative) {
        selectedCluster = cluster.items;
        break;
      }
    }

    if (selectedCluster) {
      // Pick 2 to min(4, cluster.length) items from the same affinity cluster
      const takeCount = Math.min(
        selectedCluster.length,
        2 + Math.floor(rng() * 3)
      );
      const shuffled = [...selectedCluster].sort(() => rng() - 0.5);
      for (let i = 0; i < takeCount; i++) {
        const prod = catalogByDesc.get(shuffled[i]);
        if (prod && !seen.has(prod.description)) {
          seen.add(prod.description);
          basketItems.push(prod);
        }
      }
    }

    // Add 1 to 4 general catalog items
    const extraCount = selectedCluster
      ? Math.floor(rng() * 3)
      : 1 + Math.floor(rng() * 4);
    for (let i = 0; i < extraCount; i++) {
      const prod = pickWeighted(CATALOG, rng);
      if (!seen.has(prod.description)) {
        seen.add(prod.description);
        basketItems.push(prod);
      }
    }

    // Occasionally add a duplicate line item within the same invoice (~3% of baskets)
    if (basketItems.length > 0 && rng() < 0.03) {
      basketItems.push(basketItems[0]);
    }

    // Occasionally inject missing CustomerID (~1.6% of rows) or invalid Qty/Price (~1%)
    const missingCustomerForBasket = rng() < 0.016;

    for (const prod of basketItems) {
      if (rows.length >= 6000) break;

      const anomalyRoll = rng();
      let qty: number = 1 + Math.floor(rng() * 12);
      let unitPrice: number = prod.unitPrice;
      let description = prod.description;
      let stockCode = prod.stockCode;
      let rowCustomer = missingCustomerForBasket ? '' : customerId;

      if (anomalyRoll < 0.005) {
        qty = 0; // Zero quantity anomaly
      } else if (anomalyRoll < 0.009) {
        unitPrice = 0; // Free/missing unit price anomaly
      } else if (anomalyRoll < 0.012) {
        description = ''; // Missing product description
        stockCode = prod.stockCode;
      }

      rows.push({
        rowNumber: rowNumber++,
        InvoiceNo: invoiceNo,
        StockCode: stockCode,
        Description: description,
        Quantity: qty,
        InvoiceDate: invoiceDate,
        UnitPrice: unitPrice,
        CustomerID: rowCustomer,
        Country: country,
      });
    }
  }

  cachedDefaultRows = rows;
  return rows;
}

export function rowsToCsvString(rows: RawTransactionRow[], limit?: number): string {
  const header = 'InvoiceNo,StockCode,Description,Quantity,InvoiceDate,UnitPrice,CustomerID,Country';
  const slice = typeof limit === 'number' ? rows.slice(0, limit) : rows;
  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = slice.map((r) =>
    [
      r.InvoiceNo,
      r.StockCode,
      r.Description,
      r.Quantity,
      r.InvoiceDate,
      r.UnitPrice,
      r.CustomerID,
      r.Country,
    ]
      .map(escapeCsv)
      .join(',')
  );
  return [header, ...lines].join('\n');
}
