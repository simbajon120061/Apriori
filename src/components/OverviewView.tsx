import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { RotateCcw, Search } from 'lucide-react';
import { runAprioriAnalysis } from '../lib/apriori';
import { AprioriConfig, AprioriResult, AssociationRule, PreparedDataset } from '../types/retail';
import { ChartCanvas } from './ChartCanvas';

interface OverviewViewProps {
  dataset: PreparedDataset;
  aprioriConfig: AprioriConfig;
  aprioriResult: AprioriResult;
  modelRunNumber: number;
  onNavigateToRules: () => void;
  onNavigateToDataset: () => void;
}

function truncateLabel(text: string, maxLen = 28): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

export function OverviewView({
  dataset,
  aprioriConfig,
  aprioriResult,
  modelRunNumber,
  onNavigateToRules,
  onNavigateToDataset,
}: OverviewViewProps) {
  const { validation, countries, baskets } = dataset;

  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');
  const [basketScope, setBasketScope] = useState<'all' | 'multi'>('all');
  const [productFilter, setProductFilter] = useState<string>('');

  const isFiltered =
    selectedCountry !== 'ALL' || basketScope !== 'all' || productFilter.trim() !== '';

  const filteredBaskets = useMemo(() => {
    const q = productFilter.trim().toLowerCase();
    return baskets.filter((b) => {
      if (selectedCountry !== 'ALL' && b.country !== selectedCountry) return false;
      if (basketScope === 'multi' && b.items.length < 2) return false;
      if (q && !b.items.some((item) => item.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [baskets, selectedCountry, basketScope, productFilter]);

  // Recompute descriptive product counts, basket size distribution, and rules when filtered
  const filteredMetrics = useMemo(() => {
    const count = filteredBaskets.length;
    if (count === 0) {
      return {
        basketCount: 0,
        totalValue: 0,
        totalUnits: 0,
        avgItems: 0,
        topProducts: [] as { description: string; stockCode: string; basketCount: number; support: number; totalRevenue: number }[],
        sizeBuckets: [
          { label: '1 item', count: 0 },
          { label: '2 items', count: 0 },
          { label: '3 items', count: 0 },
          { label: '4 items', count: 0 },
          { label: '5+ items', count: 0 },
        ],
        rules: [] as AssociationRule[],
      };
    }

    if (!isFiltered) {
      return {
        basketCount: validation.uniqueInvoices,
        totalValue: validation.totalRevenue,
        totalUnits: validation.totalUnitsSold,
        avgItems: validation.averageBasketSize,
        topProducts: dataset.products.slice(0, 10),
        sizeBuckets: dataset.basketSizeDistribution,
        rules: aprioriResult.rules,
      };
    }

    const prodCounts = new Map<string, number>();
    const buckets = [0, 0, 0, 0, 0];
    let totalValue = 0;
    let totalUnits = 0;
    let totalDistinctItems = 0;

    for (const b of filteredBaskets) {
      totalValue += b.totalValue;
      totalUnits += b.totalQuantity;
      totalDistinctItems += b.items.length;
      if (b.items.length === 1) buckets[0]++;
      else if (b.items.length === 2) buckets[1]++;
      else if (b.items.length === 3) buckets[2]++;
      else if (b.items.length === 4) buckets[3]++;
      else buckets[4]++;

      for (const item of b.items) {
        prodCounts.set(item, (prodCounts.get(item) ?? 0) + 1);
      }
    }

    const prodLookup = new Map(dataset.products.map((p) => [p.description, p]));
    const topProducts = Array.from(prodCounts.entries())
      .map(([description, basketCount]) => {
        const base = prodLookup.get(description);
        return {
          description,
          stockCode: base?.stockCode ?? 'N/A',
          basketCount,
          support: basketCount / count,
          totalRevenue: base?.totalRevenue ?? 0,
        };
      })
      .sort((a, b) => b.basketCount - a.basketCount)
      .slice(0, 10);

    const localApriori = runAprioriAnalysis(filteredBaskets, aprioriConfig);

    return {
      basketCount: count,
      totalValue,
      totalUnits,
      avgItems: totalDistinctItems / count,
      topProducts,
      sizeBuckets: [
        { label: '1 item', count: buckets[0] },
        { label: '2 items', count: buckets[1] },
        { label: '3 items', count: buckets[2] },
        { label: '4 items', count: buckets[3] },
        { label: '5+ items', count: buckets[4] },
      ],
      rules: localApriori.rules,
    };
  }, [
    filteredBaskets,
    isFiltered,
    validation,
    dataset.products,
    dataset.basketSizeDistribution,
    aprioriResult.rules,
    aprioriConfig,
  ]);

  // Select two distinct quantified patterns for the Insights & Actions panel
  const featuredInsights = useMemo(() => {
    const picked: AssociationRule[] = [];
    const usedPairKeys = new Set<string>();

    for (const rule of filteredMetrics.rules) {
      const signature = [...rule.antecedents, ...rule.consequents].sort().join('|');
      if (usedPairKeys.has(signature)) continue;
      usedPairKeys.add(signature);
      picked.push(rule);
      if (picked.length >= 2) break;
    }
    return picked;
  }, [filteredMetrics.rules]);

  const topProductsChartConfig = useMemo<ChartConfiguration<'bar'>>(
    () => ({
      type: 'bar',
      data: {
        labels: filteredMetrics.topProducts.map((p) => truncateLabel(p.description, 26)),
        datasets: [
          {
            label: 'Transaction Baskets',
            data: filteredMetrics.topProducts.map((p) => p.basketCount),
            backgroundColor: '#eab308',
            hoverBackgroundColor: '#ca8a04',
            borderRadius: 4,
            barPercentage: 0.72,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0f172a',
            padding: 10,
            callbacks: {
              title: (items) => {
                const idx = items[0]?.dataIndex ?? 0;
                return filteredMetrics.topProducts[idx]?.description ?? '';
              },
              label: (ctx) => {
                const prod = filteredMetrics.topProducts[ctx.dataIndex];
                if (!prod) return '';
                return ` ${prod.basketCount} baskets (${(prod.support * 100).toFixed(1)}% support)`;
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { precision: 0, font: { size: 11 } },
            title: {
              display: true,
              text: 'Purchase Baskets (Count)',
              font: { size: 11, weight: 'bold' },
              color: '#64748b',
            },
          },
          y: {
            grid: { display: false },
            ticks: { font: { size: 11 }, color: '#334155' },
          },
        },
      },
    }),
    [filteredMetrics.topProducts]
  );

  const basketDistChartConfig = useMemo<ChartConfiguration<'bar'>>(
    () => ({
      type: 'bar',
      data: {
        labels: filteredMetrics.sizeBuckets.map((b) => b.label),
        datasets: [
          {
            label: 'Invoices',
            data: filteredMetrics.sizeBuckets.map((b) => b.count),
            backgroundColor: ['#94a3b8', '#facc15', '#eab308', '#3b82f6', '#1d4ed8'],
            borderRadius: 4,
            barPercentage: 0.6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0f172a',
            padding: 10,
            callbacks: {
              label: (ctx) => {
                const count = Number(ctx.raw ?? 0);
                const pct =
                  filteredMetrics.basketCount > 0
                    ? ((count / filteredMetrics.basketCount) * 100).toFixed(1)
                    : '0.0';
                return ` ${count.toLocaleString()} baskets (${pct}%)`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 11 }, color: '#334155' },
            title: {
              display: true,
              text: 'Unique Items per Invoice',
              font: { size: 11, weight: 'bold' },
              color: '#64748b',
            },
          },
          y: {
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { precision: 0, font: { size: 11 } },
            title: {
              display: true,
              text: 'Invoice Baskets',
              font: { size: 11, weight: 'bold' },
              color: '#64748b',
            },
          },
        },
      },
    }),
    [filteredMetrics.sizeBuckets, filteredMetrics.basketCount]
  );

  const topRulesLiftChartConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const topRules = filteredMetrics.rules.slice(0, 6);
    return {
      type: 'bar',
      data: {
        labels: topRules.map(
          (r) =>
            `${truncateLabel(r.antecedents[0], 14)} → ${truncateLabel(r.consequents[0], 14)}`
        ),
        datasets: [
          {
            label: 'Lift (x)',
            data: topRules.map((r) => Number(r.lift.toFixed(2))),
            backgroundColor: '#2563eb',
            hoverBackgroundColor: '#1d4ed8',
            borderRadius: 4,
            barPercentage: 0.65,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0f172a',
            padding: 10,
            callbacks: {
              title: (items) => {
                const rule = topRules[items[0]?.dataIndex ?? 0];
                return rule
                  ? `${rule.antecedents.join(' + ')} → ${rule.consequents.join(' + ')}`
                  : '';
              },
              label: (ctx) => {
                const rule = topRules[ctx.dataIndex];
                if (!rule) return '';
                return ` Lift: ${rule.lift.toFixed(2)}x · Confidence: ${(
                  rule.confidence * 100
                ).toFixed(1)}% · Support: ${(rule.support * 100).toFixed(2)}%`;
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 } },
            title: {
              display: true,
              text: 'Lift Ratio (Multiple over Chance)',
              font: { size: 11, weight: 'bold' },
              color: '#64748b',
            },
          },
          y: {
            grid: { display: false },
            ticks: { font: { size: 11 }, color: '#334155' },
          },
        },
      },
    };
  }, [filteredMetrics.rules]);

  const cleaningSteps = [
    {
      stage: 'Raw Source Records',
      count: validation.rawRowCount,
      note: 'Imported line items prior to validation',
      status: 'Neutral',
    },
    {
      stage: 'Canceled / Return Invoices',
      count: -validation.canceledCount,
      note: 'InvoiceNo prefixed with "C"',
      status: 'Excluded',
    },
    {
      stage: 'Missing Customer Identifier',
      count: -validation.missingCustomerIdCount,
      note: 'Blank CustomerID removed for customer tracking',
      status: 'Excluded',
    },
    {
      stage: 'Missing Product / Invalid Qty or Price',
      count: -(
        validation.missingProductInfoCount +
        validation.nonPositiveQuantityCount +
        validation.invalidPriceCount
      ),
      note: 'Missing Description/StockCode, Qty <= 0, or Price <= 0',
      status: 'Excluded',
    },
    {
      stage: 'Eligible Purchase Line Items',
      count: validation.validRowCount,
      note: `${validation.duplicateLineMerges} duplicate lines merged into ${validation.uniqueInvoices.toLocaleString()} baskets`,
      status: 'Verified',
    },
  ];

  const resetFilters = () => {
    setSelectedCountry('ALL');
    setBasketScope('all');
    setProductFilter('');
  };

  return (
    <div className="space-y-6">
      {/* Page Intro */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Retail Decision Support Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            <span>{dataset.sourceName}</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>{validation.uniqueCountries} markets</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>{validation.uniqueCustomers.toLocaleString()} unique customers</span>
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onNavigateToDataset}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect Cleaning Log
          </button>
          <button
            type="button"
            onClick={onNavigateToRules}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Explore Association Rules
          </button>
        </div>
      </div>

      {/* Business Question, Unit of Observation & Feature Preparation Framing */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          <div className="md:pr-4">
            <h2 className="text-xs font-semibold text-amber-700">
              Target User, Decision &amp; Question
            </h2>
            <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
              Built for <span className="font-semibold text-slate-900">retail merchandising managers</span> deciding which SKUs to bundle or cross-sell at checkout. Question: <span className="italic">&ldquo;Which products co-occur strongly enough to justify a multi-buy bundle or checkout add-on?&rdquo;</span>
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:px-5">
            <h2 className="text-xs font-semibold text-amber-700">
              Data Source &amp; Unit of Observation
            </h2>
            <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
              Online Retail dataset (Umerkk12, Kaggle; <span className="font-mono text-slate-900">{validation.rawRowCount.toLocaleString()}</span> raw line items). Each raw row is one SKU purchase line; grouping by <span className="font-mono text-slate-900">InvoiceNo</span> makes each model observation one completed order basket.
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:pl-5">
            <h2 className="text-xs font-semibold text-amber-700">
              Feature Preparation &amp; Unsupervised Setup
            </h2>
            <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
              Drops <span className="font-mono text-slate-900">C</span>-cancellations, missing IDs/descriptions, and non-positive qty/price; deduplicates repeat SKUs per invoice; binary-encodes items (<span className="font-mono text-slate-900">1</span>/<span className="font-mono text-slate-900">0</span>). Excludes <span className="font-mono text-slate-900">Country</span> and <span className="font-mono text-slate-900">CustomerID</span> labels prior to Apriori fitting.
            </p>
          </div>
        </div>
      </section>

      {/* Interactive Slice & Filter Controls */}
      <section className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="overview-country-filter" className="font-medium text-slate-600 whitespace-nowrap">
              Market:
            </label>
            <select
              id="overview-country-filter"
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-yellow-500 cursor-pointer"
            >
              <option value="ALL">All Markets ({validation.uniqueCountries})</option>
              {countries.map((c) => (
                <option key={c.country} value={c.country}>
                  {c.country} ({c.basketCount})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setBasketScope('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                basketScope === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Baskets
            </button>
            <button
              type="button"
              onClick={() => setBasketScope('multi')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                basketScope === 'multi'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Multi-Item Only (2+)
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              placeholder="Filter baskets containing product..."
              aria-label="Filter baskets containing product"
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-yellow-500 w-60"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center lg:items-end gap-2 sm:gap-3 text-xs text-slate-500">
          <span className="text-[11px] text-slate-400">
            Updates all 4 KPIs, 3 charts, Insights &amp; Product table
          </span>
          <span className="font-mono tabular-nums text-slate-700 font-medium">
            {filteredMetrics.basketCount.toLocaleString()} / {validation.uniqueInvoices.toLocaleString()} baskets
          </span>
          {isFiltered && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </section>

      {/* Defined 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-semibold text-slate-700">Valid Transaction Baskets</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {filteredMetrics.basketCount.toLocaleString()} <span className="text-xs font-normal text-slate-500">orders</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 leading-snug tabular-nums">
            Unit: unique non-canceled invoices · Avg {filteredMetrics.avgItems.toFixed(2)} items/order · {validation.dateRangeLabel}.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-semibold text-slate-700">Gross Merchandise Revenue</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            £{filteredMetrics.totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 leading-snug tabular-nums">
            Unit: GBP (£) sum of Qty × UnitPrice across {filteredMetrics.totalUnits.toLocaleString()} eligible units ({selectedCountry === 'ALL' ? 'all markets' : selectedCountry}).
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-semibold text-slate-700">Discovered Apriori Rules</p>
          <p className="mt-2 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
            {filteredMetrics.rules.length.toLocaleString()} <span className="text-xs font-normal text-slate-500">rules</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 leading-snug tabular-nums">
            Run #{modelRunNumber} · Rules passing {(aprioriConfig.minSupport * 100).toFixed(1)}% support, {(aprioriConfig.minConfidence * 100).toFixed(0)}% conf &amp; {aprioriConfig.minLift.toFixed(1)}x lift.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-semibold text-slate-700">Peak Association Lift</p>
          <p className="mt-2 text-2xl font-semibold text-blue-700 font-mono tabular-nums">
            {filteredMetrics.rules.length > 0
              ? `${filteredMetrics.rules[0].lift.toFixed(2)}x`
              : '—'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 leading-snug">
            Unit: Lift ratio P(A∩B)/(P(A)·P(B)) across active baskets (&gt;1.0x indicates positive co-purchase affinity).
          </p>
        </div>
      </div>

      {/* Empty Filter State OR 3 Labeled Charts */}
      {filteredMetrics.basketCount === 0 ? (
        <section className="bg-white border border-dashed border-slate-300 rounded-lg p-12 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            No Transaction Baskets Match Active Filters
          </h2>
          <p className="mt-1.5 text-xs text-slate-500 max-w-md mx-auto">
            No orders matched market &ldquo;{selectedCountry === 'ALL' ? 'All Markets' : selectedCountry}&rdquo; with product filter &ldquo;{productFilter || 'any'}&rdquo;. Clear or broaden your filter criteria to restore charts and rules.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 px-4 py-2 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors cursor-pointer"
          >
            Reset All Filters
          </button>
        </section>
      ) : (
        <>
          {/* Three Labeled Interactive Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
              <div className="mb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Top 10 Frequently Purchased Products
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Original data: SKU frequency across {filteredMetrics.basketCount.toLocaleString()} active orders
                </p>
              </div>
              <div className="flex-1">
                <ChartCanvas
                  config={topProductsChartConfig}
                  heightClass="h-72"
                  ariaLabel="Top 10 Frequently Purchased Products Bar Chart"
                />
              </div>
            </section>

            <section className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
              <div className="mb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Basket Size Comparison
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Decision check: single-item vs. multi-item cross-sell opportunity
                </p>
              </div>
              <div className="flex-1">
                <ChartCanvas
                  config={basketDistChartConfig}
                  heightClass="h-72"
                  ariaLabel="Basket Size Distribution Chart"
                />
              </div>
            </section>

            <section className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
              <div className="mb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Top Co-Purchased Rules by Lift
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Apriori output: highest-lift bundles for active selection
                </p>
              </div>
              {filteredMetrics.rules.length > 0 ? (
                <div className="flex-1">
                  <ChartCanvas
                    config={topRulesLiftChartConfig}
                    heightClass="h-72"
                    ariaLabel="Top Co-Purchased Rules by Lift Chart"
                  />
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-4 border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
                  <p className="text-xs font-medium text-slate-700">
                    No rules met the current thresholds for this slice
                  </p>
                  <button
                    type="button"
                    onClick={onNavigateToRules}
                    className="mt-2.5 text-xs font-medium text-amber-700 hover:underline cursor-pointer"
                  >
                    Lower thresholds in Apriori Workbench
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Support, Confidence & Lift Results Table */}
          {filteredMetrics.rules.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Support, Confidence &amp; Lift Association Results
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Top discovered product rules ranked by Lift across {filteredMetrics.basketCount.toLocaleString()} active orders
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onNavigateToRules}
                  className="text-xs font-medium text-amber-700 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Open full {filteredMetrics.rules.length} rules
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <th className="py-2.5 px-4 font-medium">Antecedent (If Bought)</th>
                      <th className="py-2.5 px-4 font-medium">Consequent (Recommended)</th>
                      <th className="py-2.5 px-4 font-medium text-right">Support</th>
                      <th className="py-2.5 px-4 font-medium text-right">Confidence</th>
                      <th className="py-2.5 px-4 font-medium text-right">Lift</th>
                      <th className="py-2.5 px-4 font-medium">Action Strategy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMetrics.rules.slice(0, 6).map((rule) => (
                      <tr key={rule.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-medium text-slate-900 max-w-xs truncate">
                          {rule.antecedents.join(' + ')}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-950 max-w-xs truncate">
                          {rule.consequents.join(' + ')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {(rule.support * 100).toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-amber-700 whitespace-nowrap">
                          {(rule.confidence * 100).toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-blue-700 whitespace-nowrap">
                          {rule.lift.toFixed(2)}x
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                          {rule.actionType}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Quantified Insights & Feasible Actions */}
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Quantified Purchasing Patterns &amp; Recommended Retail Actions
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Based on {filteredMetrics.basketCount.toLocaleString()} {selectedCountry === 'ALL' ? '' : `${selectedCountry} `}{basketScope === 'multi' ? 'multi-item ' : ''}orders{productFilter.trim() ? ` matching "${productFilter.trim()}"` : ''}
                </p>
              </div>
              {filteredMetrics.rules.length > 0 && (
                <button
                  type="button"
                  onClick={onNavigateToRules}
                  className="text-xs font-medium text-amber-700 hover:underline whitespace-nowrap cursor-pointer"
                >
                  View all {filteredMetrics.rules.length} rules
                </button>
              )}
            </div>

            {featuredInsights.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No association rules met the active thresholds within this filtered subset. Reset filters or lower minimum support/confidence in the Apriori Workbench to generate actionable patterns.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-200">
                {featuredInsights.map((rule, idx) => (
                  <div
                    key={rule.id}
                    className={idx === 1 ? 'pt-4 md:pt-0 md:pl-6' : 'md:pr-2'}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">
                        Pattern {idx + 1} · {rule.actionType}
                      </span>
                      <span className="font-mono tabular-nums text-blue-700 font-semibold">
                        Lift {rule.lift.toFixed(2)}x · Conf {(rule.confidence * 100).toFixed(1)}% · Sup {(rule.support * 100).toFixed(2)}%
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {rule.antecedents.join(' + ')} → {rule.consequents.join(' + ')}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                      <span className="font-medium text-slate-800">Evidence ({filteredMetrics.basketCount.toLocaleString()} active orders):</span> {rule.interpretation}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
                      <span className="font-medium text-amber-800">Feasible Action:</span> {rule.recommendedAction}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Data Audit + Top Products Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Data Eligibility &amp; Cleaning Audit
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Full dataset preprocessing prior to one-hot basket encoding
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Validation Stage</th>
                  <th className="py-2.5 px-4 font-medium text-right">Records</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cleaningSteps.map((step) => (
                  <tr key={step.stage} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{step.stage}</div>
                      <div className="text-slate-500 mt-0.5">{step.note}</div>
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums font-medium ${
                        step.status === 'Excluded'
                          ? 'text-red-700'
                          : step.status === 'Verified'
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {step.count.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Product Frequency &amp; Support Summary
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Top products in the current view ranked by single-item basket support
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Code</th>
                  <th className="py-2.5 px-4 font-medium">Product Description</th>
                  <th className="py-2.5 px-4 font-medium text-right">Baskets</th>
                  <th className="py-2.5 px-4 font-medium text-right">Support</th>
                  <th className="py-2.5 px-4 font-medium text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMetrics.topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No products match the active filter.
                    </td>
                  </tr>
                ) : (
                  filteredMetrics.topProducts.slice(0, 7).map((prod) => (
                    <tr key={prod.description} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {prod.stockCode}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 max-w-xs truncate">
                        {prod.description}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {prod.basketCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700 font-medium">
                        {(prod.support * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        £{prod.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
