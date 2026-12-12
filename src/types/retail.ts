export interface RawTransactionRow {
  rowNumber: number;
  InvoiceNo: string;
  StockCode: string;
  Description: string;
  Quantity: number | string;
  InvoiceDate: string;
  UnitPrice: number | string;
  CustomerID: string;
  Country: string;
}

export interface ValidTransactionRow {
  rowNumber: number;
  InvoiceNo: string;
  StockCode: string;
  Description: string;
  Quantity: number;
  InvoiceDate: string;
  UnitPrice: number;
  CustomerID: string;
  Country: string;
  LineTotal: number;
}

export type ExclusionReason =
  | 'Canceled Invoice'
  | 'Missing CustomerID'
  | 'Missing Product Info'
  | 'Non-Positive Quantity'
  | 'Invalid Unit Price';

export interface ExcludedRowRecord {
  rowNumber: number;
  InvoiceNo: string;
  StockCode: string;
  Description: string;
  Quantity: string;
  UnitPrice: string;
  CustomerID: string;
  Reason: ExclusionReason;
}

export interface ValidationSummary {
  rawRowCount: number;
  validRowCount: number;
  excludedRowCount: number;
  canceledCount: number;
  missingCustomerIdCount: number;
  missingProductInfoCount: number;
  nonPositiveQuantityCount: number;
  invalidPriceCount: number;
  duplicateLineMerges: number;
  uniqueInvoices: number;
  uniqueProducts: number;
  uniqueCustomers: number;
  uniqueCountries: number;
  totalUnitsSold: number;
  totalRevenue: number;
  averageBasketSize: number;
  averageBasketValue: number;
  dateRangeLabel: string;
}

export interface TransactionBasket {
  invoiceNo: string;
  customerId: string;
  country: string;
  invoiceDate: string;
  items: string[];
  totalQuantity: number;
  totalValue: number;
}

export interface ProductSummary {
  description: string;
  stockCode: string;
  basketCount: number;
  support: number;
  totalQuantity: number;
  avgUnitPrice: number;
  totalRevenue: number;
}

export interface CountrySummary {
  country: string;
  basketCount: number;
  revenue: number;
  share: number;
}

export interface BasketSizeBucket {
  label: string;
  count: number;
}

export interface FrequentItemset {
  id: string;
  items: string[];
  length: number;
  supportCount: number;
  support: number;
}

export type RetailActionType =
  | 'Product Bundle'
  | 'Checkout Cross-Sell'
  | 'Category Co-Placement'
  | 'Targeted Promotion';

export interface AssociationRule {
  id: string;
  antecedents: string[];
  consequents: string[];
  antecedentSupport: number;
  consequentSupport: number;
  support: number;
  supportCount: number;
  confidence: number;
  lift: number;
  leverage: number;
  conviction: number;
  strengthLabel: 'Strong' | 'Moderate' | 'Notable';
  actionType: RetailActionType;
  interpretation: string;
  recommendedAction: string;
}

export interface AprioriConfig {
  minSupport: number;
  minConfidence: number;
  minLift: number;
  maxLen: number;
}

export interface AprioriResult {
  config: AprioriConfig;
  totalBaskets: number;
  frequentItemsets: FrequentItemset[];
  rules: AssociationRule[];
  itemsetCountsByLength: Record<number, number>;
  executionTimeMs: number;
}

export interface PreparedDataset {
  sourceName: string;
  sourceSubtitle: string;
  isDefaultDataset: boolean;
  validation: ValidationSummary;
  baskets: TransactionBasket[];
  products: ProductSummary[];
  countries: CountrySummary[];
  basketSizeDistribution: BasketSizeBucket[];
  excludedSample: ExcludedRowRecord[];
}

export interface ProductRecommendation {
  product: string;
  stockCode: string;
  avgUnitPrice: number;
  matchedAntecedents: string[];
  confidence: number;
  lift: number;
  support: number;
  actionType: RetailActionType;
  rationale: string;
}

export type NavTab = 'overview' | 'apriori' | 'recommender' | 'dataset';
