import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { Plus, Search, ShoppingBasket, Trash2, X } from 'lucide-react';
import { getProductRecommendations } from '../lib/apriori';
import { AprioriResult, ProductSummary } from '../types/retail';
import { ChartCanvas } from './ChartCanvas';

interface RecommenderViewProps {
  products: ProductSummary[];
  aprioriResult: AprioriResult;
  cartItems: string[];
  onCartChange: (items: string[]) => void;
  onNavigateToApriori: () => void;
}

export function RecommenderView({
  products,
  aprioriResult,
  cartItems,
  onCartChange,
  onNavigateToApriori,
}: RecommenderViewProps) {
  const [catalogSearch, setCatalogSearch] = useState('');

  const recommendations = useMemo(
    () => getProductRecommendations(cartItems, aprioriResult.rules, products),
    [cartItems, aprioriResult.rules, products]
  );

  // Build dynamic quick-test baskets from discovered rules or top products
  const quickBaskets = useMemo(() => {
    const productSet = new Set(products.map((p) => p.description));
    const presets: { label: string; items: string[] }[] = [];

    const candidatePresets = [
      {
        label: 'Regency Tea Service',
        items: ['GREEN REGENCY TEACUP AND SAUCER'],
      },
      {
        label: 'Retrospot Jumbo Bag',
        items: ['JUMBO BAG RED RETROSPOT'],
      },
      {
        label: 'Home Bakery Kit',
        items: ['SET OF 3 CAKE TINS PANTRY DESIGN', 'PACK OF 72 RETROSPOT CAKE CASES'],
      },
      {
        label: 'Heart T-Light Decor',
        items: ['WHITE HANGING HEART T-LIGHT HOLDER'],
      },
    ];

    for (const preset of candidatePresets) {
      const validItems = preset.items.filter((i) => productSet.has(i));
      if (validItems.length > 0) {
        presets.push({ label: preset.label, items: validItems });
      }
    }

    // Fallback for custom uploaded datasets: take top rule antecedents
    if (presets.length === 0 && aprioriResult.rules.length > 0) {
      const seen = new Set<string>();
      for (const rule of aprioriResult.rules) {
        const key = rule.antecedents.join('|');
        if (!seen.has(key)) {
          seen.add(key);
          presets.push({
            label: rule.antecedents[0].slice(0, 24),
            items: rule.antecedents,
          });
        }
        if (presets.length >= 3) break;
      }
    }

    return presets;
  }, [products, aprioriResult.rules]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const cartSet = new Set(cartItems);
    return products
      .filter((p) => !cartSet.has(p.description))
      .filter(
        (p) =>
          !q ||
          p.description.toLowerCase().includes(q) ||
          p.stockCode.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [products, cartItems, catalogSearch]);

  const addItem = (desc: string) => {
    if (!cartItems.includes(desc)) {
      onCartChange([...cartItems, desc]);
    }
  };

  const removeItem = (desc: string) => {
    onCartChange(cartItems.filter((item) => item !== desc));
  };

  const recChartConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const topRecs = recommendations.slice(0, 6);
    return {
      type: 'bar',
      data: {
        labels: topRecs.map((r) =>
          r.product.length > 26 ? `${r.product.slice(0, 25)}…` : r.product
        ),
        datasets: [
          {
            label: 'Confidence (%)',
            data: topRecs.map((r) => Number((r.confidence * 100).toFixed(1))),
            backgroundColor: '#eab308',
            hoverBackgroundColor: '#ca8a04',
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
              title: (items) => topRecs[items[0]?.dataIndex ?? 0]?.product ?? '',
              label: (ctx) => {
                const rec = topRecs[ctx.dataIndex];
                if (!rec) return '';
                return ` Confidence: ${(rec.confidence * 100).toFixed(1)}% · Lift: ${rec.lift.toFixed(2)}x`;
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            max: 100,
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 } },
            title: {
              display: true,
              text: 'Rule Confidence (%)',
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
  }, [recommendations]);

  const basketSubtotal = useMemo(() => {
    const lookup = new Map(products.map((p) => [p.description, p.avgUnitPrice]));
    return cartItems.reduce((sum, item) => sum + (lookup.get(item) ?? 0), 0);
  }, [cartItems, products]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Product Recommendation Simulator
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select products in a customer basket to generate real-time cross-sell and bundle recommendations from active Apriori rules.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateToApriori}
          className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          Tune Rule Thresholds
        </button>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Customer Basket & Product Picker */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShoppingBasket className="w-4 h-4 text-amber-700" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Simulated Customer Basket
              </h2>
            </div>
            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={() => onCartChange([])}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear Basket
              </button>
            )}
          </div>

          {/* Quick Scenario Presets */}
          {quickBaskets.length > 0 && (
            <div>
              <p className="text-xs font-medium text-slate-500 mb-2">Quick Retail Scenarios</p>
              <div className="flex flex-wrap gap-1.5">
                {quickBaskets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onCartChange(preset.items)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selected Cart Items */}
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
            {cartItems.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500">
                Your simulated basket is empty. Choose a quick scenario above or add products from the catalog below.
              </div>
            ) : (
              <>
                {cartItems.map((item) => (
                  <div
                    key={item}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-medium text-slate-900 truncate">{item}</span>
                    <button
                      type="button"
                      onClick={() => removeItem(item)}
                      aria-label={`Remove ${item} from basket`}
                      className="p-1 text-slate-400 hover:text-red-700 rounded transition-colors shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
                <div className="px-3.5 py-2.5 bg-slate-50 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    {cartItems.length} item{cartItems.length === 1 ? '' : 's'} selected
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    Est. Unit Total: £{basketSubtotal.toFixed(2)}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Product Catalog Picker */}
          <div className="space-y-2.5">
            <label htmlFor="catalog-search" className="block text-xs font-medium text-slate-700">
              Add Products from Retail Catalog
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="catalog-search"
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search SKU or description..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-yellow-500/25 focus:border-yellow-500"
              />
            </div>

            <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
              {filteredCatalog.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  No matching products available to add.
                </div>
              ) : (
                filteredCatalog.map((prod) => (
                  <button
                    key={prod.description}
                    type="button"
                    onClick={() => addItem(prod.description)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 truncate">
                        {prod.description}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {prod.stockCode} · £{prod.avgUnitPrice.toFixed(2)} · {(prod.support * 100).toFixed(1)}% support
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 shrink-0">
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Right: Recommendations Results */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Recommended Add-On Products
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Evaluated against {aprioriResult.rules.length.toLocaleString()} active Apriori rules (Min Support {(aprioriResult.config.minSupport * 100).toFixed(1)}% · Min Conf {(aprioriResult.config.minConfidence * 100).toFixed(0)}%)
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums font-medium text-slate-600">
                {recommendations.length} match{recommendations.length === 1 ? '' : 'es'}
              </span>
            </div>

            {cartItems.length === 0 ? (
              <div className="py-12 px-4 text-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
                <p className="text-sm font-medium text-slate-700">
                  Add at least one item to generate recommendations
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Select a quick retail scenario on the left or search the catalog to see how Apriori rules power real-time cross-selling.
                </p>
              </div>
            ) : recommendations.length === 0 ? (
              <div className="py-10 px-4 text-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
                <p className="text-sm font-medium text-slate-700">
                  No matching recommendations at current thresholds
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Try adding a high-frequency product or lowering Minimum Support / Confidence in the Apriori Workbench.
                </p>
                <button
                  type="button"
                  onClick={onNavigateToApriori}
                  className="mt-3 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors cursor-pointer"
                >
                  Adjust Apriori Thresholds
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {recommendations.map((rec, index) => (
                  <div key={rec.product} className="p-4 hover:bg-slate-50/70 transition-colors">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums font-semibold text-amber-700">
                            #{index + 1}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{rec.actionType}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">SKU {rec.stockCode}</span>
                        </div>
                        <h3 className="mt-1 text-sm font-semibold text-slate-900">
                          {rec.product}
                        </h3>
                        <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                          Triggered by <span className="font-medium text-slate-800">{rec.matchedAntecedents.join(' + ')}</span>. {rec.rationale}
                        </p>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums">
                          <span className="text-slate-600">
                            {(rec.support * 100).toFixed(1)}% sup
                          </span>
                          <span className="text-amber-700 font-semibold">
                            {(rec.confidence * 100).toFixed(1)}% conf
                          </span>
                          <span className="text-blue-700 font-semibold">
                            {rec.lift.toFixed(2)}x lift
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => addItem(rec.product)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-amber-950 bg-yellow-100 hover:bg-yellow-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          Add (£{rec.avgUnitPrice.toFixed(2)})
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {recommendations.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="mb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Recommendation Confidence Ranking
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Probability that a customer purchasing the current basket will add each item
                </p>
              </div>
              <ChartCanvas
                config={recChartConfig}
                heightClass="h-56"
                ariaLabel="Recommendation Confidence Ranking Chart"
              />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
