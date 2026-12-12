import {
  AprioriConfig,
  AprioriResult,
  AssociationRule,
  BasketSizeBucket,
  CountrySummary,
  ExcludedRowRecord,
  FrequentItemset,
  PreparedDataset,
  ProductRecommendation,
  ProductSummary,
  RawTransactionRow,
  RetailActionType,
  TransactionBasket,
  ValidTransactionRow,
} from '../types/retail';

export interface DatasetPreparationResult {
  ok: boolean;
  dataset?: PreparedDataset;
  error?: string;
}

export function prepareRetailDataset(
  rawRows: RawTransactionRow[],
  sourceName: string,
  sourceSubtitle: string,
  isDefaultDataset: boolean
): DatasetPreparationResult {
  if (!rawRows || rawRows.length === 0) {
    return {
      ok: false,
      error: 'The dataset contains zero records. Please provide a valid retail transaction CSV.',
    };
  }

  let canceledCount = 0;
  let missingCustomerIdCount = 0;
  let missingProductInfoCount = 0;
  let nonPositiveQuantityCount = 0;
  let invalidPriceCount = 0;

  const excludedSample: ExcludedRowRecord[] = [];
  const validRows: ValidTransactionRow[] = [];

  for (const row of rawRows) {
    const invoiceNo = String(row.InvoiceNo ?? '').trim();
    const stockCode = String(row.StockCode ?? '').trim();
    const description = String(row.Description ?? '').trim().replace(/\s+/g, ' ');
    const customerId = String(row.CustomerID ?? '').trim();
    const country = String(row.Country ?? '').trim() || 'Unspecified';
    const qtyNum = Number(row.Quantity);
    const priceNum = Number(row.UnitPrice);

    let exclusionReason: ExcludedRowRecord['Reason'] | null = null;

    if (!invoiceNo || invoiceNo.toUpperCase().startsWith('C')) {
      exclusionReason = 'Canceled Invoice';
      canceledCount++;
    } else if (!description || !stockCode) {
      exclusionReason = 'Missing Product Info';
      missingProductInfoCount++;
    } else if (!customerId) {
      exclusionReason = 'Missing CustomerID';
      missingCustomerIdCount++;
    } else if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      exclusionReason = 'Non-Positive Quantity';
      nonPositiveQuantityCount++;
    } else if (!Number.isFinite(priceNum) || priceNum <= 0) {
      exclusionReason = 'Invalid Unit Price';
      invalidPriceCount++;
    }

    if (exclusionReason) {
      if (excludedSample.length < 60) {
        excludedSample.push({
          rowNumber: row.rowNumber,
          InvoiceNo: invoiceNo || '(empty)',
          StockCode: stockCode || '(empty)',
          Description: description || '(empty)',
          Quantity: String(row.Quantity ?? ''),
          UnitPrice: String(row.UnitPrice ?? ''),
          CustomerID: customerId || '(missing)',
          Reason: exclusionReason,
        });
      }
      continue;
    }

    validRows.push({
      rowNumber: row.rowNumber,
      InvoiceNo: invoiceNo,
      StockCode: stockCode,
      Description: description,
      Quantity: qtyNum,
      InvoiceDate: String(row.InvoiceDate ?? '').trim() || 'N/A',
      UnitPrice: priceNum,
      CustomerID: customerId,
      Country: country,
      LineTotal: qtyNum * priceNum,
    });
  }

  // Group into transaction baskets by InvoiceNo & deduplicate recurring items per basket
  const basketMap = new Map<
    string,
    {
      invoiceNo: string;
      customerId: string;
      country: string;
      invoiceDate: string;
      itemSet: Set<string>;
      totalQuantity: number;
      totalValue: number;
    }
  >();

  let duplicateLineMerges = 0;

  // Product stats aggregation
  const productMap = new Map<
    string,
    {
      description: string;
      stockCode: string;
      baskets: Set<string>;
      totalQuantity: number;
      totalRevenue: number;
      priceSum: number;
      priceCount: number;
    }
  >();

  const customerSet = new Set<string>();
  const countryMap = new Map<string, { baskets: Set<string>; revenue: number }>();

  let totalUnitsSold = 0;
  let totalRevenue = 0;

  for (const row of validRows) {
    totalUnitsSold += row.Quantity;
    totalRevenue += row.LineTotal;
    customerSet.add(row.CustomerID);

    let basket = basketMap.get(row.InvoiceNo);
    if (!basket) {
      basket = {
        invoiceNo: row.InvoiceNo,
        customerId: row.CustomerID,
        country: row.Country,
        invoiceDate: row.InvoiceDate,
        itemSet: new Set<string>(),
        totalQuantity: 0,
        totalValue: 0,
      };
      basketMap.set(row.InvoiceNo, basket);
    }

    if (basket.itemSet.has(row.Description)) {
      duplicateLineMerges++;
    } else {
      basket.itemSet.add(row.Description);
    }
    basket.totalQuantity += row.Quantity;
    basket.totalValue += row.LineTotal;

    let prod = productMap.get(row.Description);
    if (!prod) {
      prod = {
        description: row.Description,
        stockCode: row.StockCode,
        baskets: new Set<string>(),
        totalQuantity: 0,
        totalRevenue: 0,
        priceSum: 0,
        priceCount: 0,
      };
      productMap.set(row.Description, prod);
    }
    prod.baskets.add(row.InvoiceNo);
    prod.totalQuantity += row.Quantity;
    prod.totalRevenue += row.LineTotal;
    prod.priceSum += row.UnitPrice;
    prod.priceCount += 1;

    let countryEntry = countryMap.get(row.Country);
    if (!countryEntry) {
      countryEntry = { baskets: new Set<string>(), revenue: 0 };
      countryMap.set(row.Country, countryEntry);
    }
    countryEntry.baskets.add(row.InvoiceNo);
    countryEntry.revenue += row.LineTotal;
  }

  const baskets: TransactionBasket[] = Array.from(basketMap.values()).map((b) => ({
    invoiceNo: b.invoiceNo,
    customerId: b.customerId,
    country: b.country,
    invoiceDate: b.invoiceDate,
    items: Array.from(b.itemSet).sort(),
    totalQuantity: b.totalQuantity,
    totalValue: b.totalValue,
  }));

  if (baskets.length < 5) {
    return {
      ok: false,
      error: `Insufficient eligible transactions after data cleaning. Found only ${baskets.length} valid invoice basket(s) out of ${rawRows.length} raw row(s). At least 5 valid baskets are required for meaningful Apriori analysis.`,
    };
  }

  if (productMap.size < 2) {
    return {
      ok: false,
      error: `Insufficient product variety after cleaning. Found only ${productMap.size} unique product(s). At least 2 distinct products are required to discover association rules.`,
    };
  }

  const totalBaskets = baskets.length;

  const products: ProductSummary[] = Array.from(productMap.values())
    .map((p) => ({
      description: p.description,
      stockCode: p.stockCode,
      basketCount: p.baskets.size,
      support: p.baskets.size / totalBaskets,
      totalQuantity: p.totalQuantity,
      avgUnitPrice: p.priceSum / p.priceCount,
      totalRevenue: p.totalRevenue,
    }))
    .sort((a, b) => b.basketCount - a.basketCount || b.totalQuantity - a.totalQuantity);

  const countries: CountrySummary[] = Array.from(countryMap.entries())
    .map(([country, data]) => ({
      country,
      basketCount: data.baskets.size,
      revenue: data.revenue,
      share: data.baskets.size / totalBaskets,
    }))
    .sort((a, b) => b.basketCount - a.basketCount);

  // Basket size buckets (1 item, 2 items, 3 items, 4 items, 5+ items)
  const bucketCounts = [0, 0, 0, 0, 0];
  let totalItemsAcrossBaskets = 0;
  for (const basket of baskets) {
    const len = basket.items.length;
    totalItemsAcrossBaskets += len;
    if (len === 1) bucketCounts[0]++;
    else if (len === 2) bucketCounts[1]++;
    else if (len === 3) bucketCounts[2]++;
    else if (len === 4) bucketCounts[3]++;
    else bucketCounts[4]++;
  }

  const basketSizeDistribution: BasketSizeBucket[] = [
    { label: '1 item', count: bucketCounts[0] },
    { label: '2 items', count: bucketCounts[1] },
    { label: '3 items', count: bucketCounts[2] },
    { label: '4 items', count: bucketCounts[3] },
    { label: '5+ items', count: bucketCounts[4] },
  ];

  const excludedRowCount =
    canceledCount +
    missingCustomerIdCount +
    missingProductInfoCount +
    nonPositiveQuantityCount +
    invalidPriceCount;

  // Compute observed date span from valid rows
  let minDateMs = Infinity;
  let maxDateMs = -Infinity;
  for (const row of validRows) {
    const parsed = Date.parse(row.InvoiceDate);
    if (!Number.isNaN(parsed)) {
      if (parsed < minDateMs) minDateMs = parsed;
      if (parsed > maxDateMs) maxDateMs = parsed;
    }
  }
  const formatShortDate = (ms: number) =>
    new Date(ms).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  const dateRangeLabel =
    Number.isFinite(minDateMs) && Number.isFinite(maxDateMs)
      ? `${formatShortDate(minDateMs)} – ${formatShortDate(maxDateMs)}`
      : 'Full Imported Period';

  return {
    ok: true,
    dataset: {
      sourceName,
      sourceSubtitle,
      isDefaultDataset,
      validation: {
        rawRowCount: rawRows.length,
        validRowCount: validRows.length,
        excludedRowCount,
        canceledCount,
        missingCustomerIdCount,
        missingProductInfoCount,
        nonPositiveQuantityCount,
        invalidPriceCount,
        duplicateLineMerges,
        uniqueInvoices: totalBaskets,
        uniqueProducts: products.length,
        uniqueCustomers: customerSet.size,
        uniqueCountries: countries.length,
        totalUnitsSold,
        totalRevenue,
        averageBasketSize: totalItemsAcrossBaskets / totalBaskets,
        averageBasketValue: totalRevenue / totalBaskets,
        dateRangeLabel,
      },
      baskets,
      products,
      countries,
      basketSizeDistribution,
      excludedSample,
    },
  };
}

function keyOf(indices: number[]): string {
  return indices.join('|');
}

function buildRuleInsight(
  antecedents: string[],
  consequents: string[],
  support: number,
  confidence: number,
  lift: number
): {
  strengthLabel: AssociationRule['strengthLabel'];
  actionType: RetailActionType;
  interpretation: string;
  recommendedAction: string;
} {
  const antText = antecedents.join(' + ');
  const conText = consequents.join(' + ');
  const confPct = (confidence * 100).toFixed(1);
  const supPct = (support * 100).toFixed(1);

  let strengthLabel: AssociationRule['strengthLabel'] = 'Notable';
  if (lift >= 3.0 && confidence >= 0.55) {
    strengthLabel = 'Strong';
  } else if (lift >= 1.8 && confidence >= 0.4) {
    strengthLabel = 'Moderate';
  }

  let actionType: RetailActionType = 'Category Co-Placement';
  let recommendedAction = '';

  if (confidence >= 0.65 && lift >= 3.0) {
    actionType = 'Product Bundle';
    recommendedAction = `Create a curated multi-buy bundle pairing ${antText} with ${conText} at a 5%–10% bundle incentive to capture high repeat affinity.`;
  } else if (confidence >= 0.5) {
    actionType = 'Checkout Cross-Sell';
    recommendedAction = `Surface ${conText} as an automated "Frequently Bought Together" checkout add-on whenever ${antText} enters the cart.`;
  } else if (lift >= 2.2) {
    actionType = 'Targeted Promotion';
    recommendedAction = `Run a targeted email or loyalty offer promoting ${conText} to customers with prior purchases of ${antText}.`;
  } else {
    actionType = 'Category Co-Placement';
    recommendedAction = `Position ${conText} adjacent to ${antText} in storefront category merchandising and product detail pages.`;
  }

  const interpretation = `${confPct}% of baskets containing ${antText} also include ${conText} (${supPct}% of all orders; ${lift.toFixed(2)}x more likely than independent chance).`;

  return {
    strengthLabel,
    actionType,
    interpretation,
    recommendedAction,
  };
}

function generateNonEmptySubsets(items: number[]): number[][] {
  const subsets: number[][] = [];
  const total = 1 << items.length;
  // Exclude 0 (empty) and total - 1 (full set)
  for (let mask = 1; mask < total - 1; mask++) {
    const sub: number[] = [];
    for (let bit = 0; bit < items.length; bit++) {
      if (mask & (1 << bit)) {
        sub.push(items[bit]);
      }
    }
    subsets.push(sub);
  }
  return subsets;
}

export function runAprioriAnalysis(
  baskets: TransactionBasket[],
  config: AprioriConfig
): AprioriResult {
  const t0 = performance.now();
  const totalBaskets = baskets.length;

  if (totalBaskets === 0) {
    return {
      config,
      totalBaskets: 0,
      frequentItemsets: [],
      rules: [],
      itemsetCountsByLength: {},
      executionTimeMs: 0,
    };
  }

  const minCount = Math.max(1, Math.ceil(config.minSupport * totalBaskets));

  // 1. Index items & count L1
  const itemCounts = new Map<string, number>();
  for (const b of baskets) {
    for (const item of b.items) {
      itemCounts.set(item, (itemCounts.get(item) ?? 0) + 1);
    }
  }

  // Keep only frequent 1-items and assign compact integer IDs sorted alphabetically
  const frequentNames = Array.from(itemCounts.entries())
    .filter(([, count]) => count >= minCount)
    .map(([name]) => name)
    .sort();

  const nameToId = new Map<string, number>();
  frequentNames.forEach((name, idx) => nameToId.set(name, idx));

  // Convert each basket to a sorted array of frequent integer item IDs (dropping infrequent items)
  const encodedBaskets: Set<number>[] = [];
  for (const b of baskets) {
    const set = new Set<number>();
    for (const item of b.items) {
      const id = nameToId.get(item);
      if (id !== undefined) set.add(id);
    }
    if (set.size > 0) {
      encodedBaskets.push(set);
    }
  }

  const supportCountMap = new Map<string, number>();
  const allFrequentSets: { indices: number[]; count: number }[] = [];
  const itemsetCountsByLength: Record<number, number> = {};

  // Build L1
  let prevLevel: number[][] = [];
  for (let id = 0; id < frequentNames.length; id++) {
    const count = itemCounts.get(frequentNames[id]) ?? 0;
    const indices = [id];
    const k = keyOf(indices);
    supportCountMap.set(k, count);
    allFrequentSets.push({ indices, count });
    prevLevel.push(indices);
  }
  if (prevLevel.length > 0) {
    itemsetCountsByLength[1] = prevLevel.length;
  }

  // Generate L2 .. L_maxLen via Apriori candidate generation + downward closure pruning
  const maxLen = Math.max(2, Math.min(4, config.maxLen));
  for (let k = 2; k <= maxLen && prevLevel.length >= 2; k++) {
    const prevSetKeys = new Set(prevLevel.map(keyOf));
    const candidates: number[][] = [];
    const seenCandidateKeys = new Set<string>();

    for (let i = 0; i < prevLevel.length; i++) {
      for (let j = i + 1; j < prevLevel.length; j++) {
        const a = prevLevel[i];
        const b = prevLevel[j];

        // Join step: first k-2 elements must match
        let prefixMatches = true;
        for (let p = 0; p < k - 2; p++) {
          if (a[p] !== b[p]) {
            prefixMatches = false;
            break;
          }
        }
        if (!prefixMatches) continue;

        const merged = [...a.slice(0, k - 2), Math.min(a[k - 2], b[k - 2]), Math.max(a[k - 2], b[k - 2])];
        const mergedKey = keyOf(merged);
        if (seenCandidateKeys.has(mergedKey)) continue;

        // Prune step: all (k-1)-subsets must be frequent
        let allSubsetsFrequent = true;
        for (let skip = 0; skip < merged.length; skip++) {
          const subset = merged.filter((_, idx) => idx !== skip);
          if (!prevSetKeys.has(keyOf(subset))) {
            allSubsetsFrequent = false;
            break;
          }
        }
        if (allSubsetsFrequent) {
          seenCandidateKeys.add(mergedKey);
          candidates.push(merged);
        }
      }
    }

    if (candidates.length === 0) break;

    // Count candidate support across encoded baskets (skip baskets smaller than k)
    const candidateCounts = new Int32Array(candidates.length);
    for (const basketSet of encodedBaskets) {
      if (basketSet.size < k) continue;
      for (let c = 0; c < candidates.length; c++) {
        const cand = candidates[c];
        let present = true;
        for (let m = 0; m < k; m++) {
          if (!basketSet.has(cand[m])) {
            present = false;
            break;
          }
        }
        if (present) {
          candidateCounts[c]++;
        }
      }
    }

    const nextLevel: number[][] = [];
    for (let c = 0; c < candidates.length; c++) {
      const count = candidateCounts[c];
      if (count >= minCount) {
        const cand = candidates[c];
        supportCountMap.set(keyOf(cand), count);
        allFrequentSets.push({ indices: cand, count });
        nextLevel.push(cand);
      }
    }

    if (nextLevel.length === 0) break;
    itemsetCountsByLength[k] = nextLevel.length;
    prevLevel = nextLevel;

    // Safety cap on massive combinatorial explosions if user picks ultra-low support
    if (allFrequentSets.length > 1500) break;
  }

  const frequentItemsets: FrequentItemset[] = allFrequentSets
    .map((entry) => ({
      id: keyOf(entry.indices),
      items: entry.indices.map((id) => frequentNames[id]),
      length: entry.indices.length,
      supportCount: entry.count,
      support: entry.count / totalBaskets,
    }))
    .sort((a, b) => b.support - a.support || b.length - a.length);

  // Generate Association Rules from frequent itemsets of length >= 2
  const rules: AssociationRule[] = [];
  for (const itemset of allFrequentSets) {
    if (itemset.indices.length < 2) continue;

    const unionSupport = itemset.count / totalBaskets;
    const subsets = generateNonEmptySubsets(itemset.indices);

    for (const antIndices of subsets) {
      const antSet = new Set(antIndices);
      const conIndices = itemset.indices.filter((id) => !antSet.has(id));

      const antCount = supportCountMap.get(keyOf(antIndices));
      const conCount = supportCountMap.get(keyOf(conIndices));
      if (!antCount || !conCount) continue;

      const antSupport = antCount / totalBaskets;
      const conSupport = conCount / totalBaskets;
      const confidence = unionSupport / antSupport;
      const lift = confidence / conSupport;

      if (confidence + 1e-9 < config.minConfidence) continue;
      if (lift + 1e-9 < config.minLift) continue;

      const leverage = unionSupport - antSupport * conSupport;
      const conviction =
        confidence >= 0.999999 ? 999.99 : (1 - conSupport) / (1 - confidence);

      const antecedents = antIndices.map((id) => frequentNames[id]);
      const consequents = conIndices.map((id) => frequentNames[id]);
      const insight = buildRuleInsight(
        antecedents,
        consequents,
        unionSupport,
        confidence,
        lift
      );

      rules.push({
        id: `${keyOf(antIndices)}=>${keyOf(conIndices)}`,
        antecedents,
        consequents,
        antecedentSupport: antSupport,
        consequentSupport: conSupport,
        support: unionSupport,
        supportCount: itemset.count,
        confidence,
        lift,
        leverage,
        conviction,
        ...insight,
      });
    }
  }

  rules.sort((a, b) => b.lift - a.lift || b.confidence - a.confidence || b.support - a.support);

  const executionTimeMs = Math.max(1, Math.round(performance.now() - t0));

  return {
    config,
    totalBaskets,
    frequentItemsets,
    rules: rules.slice(0, 600),
    itemsetCountsByLength,
    executionTimeMs,
  };
}

export function getProductRecommendations(
  cartItems: string[],
  rules: AssociationRule[],
  products: ProductSummary[]
): ProductRecommendation[] {
  if (cartItems.length === 0 || rules.length === 0) {
    return [];
  }

  const cartSet = new Set(cartItems);
  const productLookup = new Map(products.map((p) => [p.description, p]));
  const bestByProduct = new Map<string, ProductRecommendation>();

  for (const rule of rules) {
    const allAntecedentsInCart = rule.antecedents.every((item) => cartSet.has(item));
    if (!allAntecedentsInCart) continue;

    for (const candidate of rule.consequents) {
      if (cartSet.has(candidate)) continue;

      const prodMeta = productLookup.get(candidate);
      const existing = bestByProduct.get(candidate);
      const score = rule.confidence * 0.6 + Math.min(rule.lift, 15) * 0.04;
      const existingScore = existing
        ? existing.confidence * 0.6 + Math.min(existing.lift, 15) * 0.04
        : -1;

      if (!existing || score > existingScore) {
        bestByProduct.set(candidate, {
          product: candidate,
          stockCode: prodMeta?.stockCode ?? 'N/A',
          avgUnitPrice: prodMeta?.avgUnitPrice ?? 0,
          matchedAntecedents: rule.antecedents,
          confidence: rule.confidence,
          lift: rule.lift,
          support: rule.support,
          actionType: rule.actionType,
          rationale: rule.interpretation,
        });
      }
    }
  }

  return Array.from(bestByProduct.values()).sort(
    (a, b) => b.confidence - a.confidence || b.lift - a.lift
  );
}
