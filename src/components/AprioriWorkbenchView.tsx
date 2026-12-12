import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ArrowRight, Download, Play, Search, SlidersHorizontal } from 'lucide-react';
import { AprioriConfig, AprioriResult, AssociationRule } from '../types/retail';
import { ChartCanvas } from './ChartCanvas';

interface AprioriWorkbenchViewProps {
  config: AprioriConfig;
  onFitModel: (next: AprioriConfig) => void;
  modelRunNumber: number;
  uniqueProductCount: number;
  result: AprioriResult;
  onSendToRecommender: (items: string[]) => void;
}

type TableMode = 'rules' | 'itemsets';
type SortMetric = 'lift' | 'confidence' | 'support';

export function AprioriWorkbenchView({
  config,
  onFitModel,
  modelRunNumber,
  uniqueProductCount,
  result,
  onSendToRecommender,
}: AprioriWorkbenchViewProps) {
  const [draftConfig, setDraftConfig] = useState<AprioriConfig>(config);
  const [tableMode, setTableMode] = useState<TableMode>('rules');
  const [sortMetric, setSortMetric] = useState<SortMetric>('lift');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [itemsetLengthFilter, setItemsetLengthFilter] = useState<number | 'all'>('all');

  useEffect(() => {
    setDraftConfig(config);
  }, [config]);

  const hasPendingChanges =
    draftConfig.minSupport !== config.minSupport ||
    draftConfig.minConfidence !== config.minConfidence ||
    draftConfig.minLift !== config.minLift ||
    draftConfig.maxLen !== config.maxLen;

  const sortedAndFilteredRules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? result.rules.filter(
          (r) =>
            r.antecedents.some((a) => a.toLowerCase().includes(q)) ||
            r.consequents.some((c) => c.toLowerCase().includes(q)) ||
            r.actionType.toLowerCase().includes(q)
        )
      : result.rules;

    return [...filtered].sort((a, b) => {
      if (sortMetric === 'confidence') {
        return b.confidence - a.confidence || b.lift - a.lift;
      }
      if (sortMetric === 'support') {
        return b.support - a.support || b.lift - a.lift;
      }
      return b.lift - a.lift || b.confidence - a.confidence;
    });
  }, [result.rules, searchQuery, sortMetric]);

  const activeRule: AssociationRule | null = useMemo(() => {
    if (sortedAndFilteredRules.length === 0) return null;
    if (selectedRuleId) {
      const found = sortedAndFilteredRules.find((r) => r.id === selectedRuleId);
      if (found) return found;
    }
    return sortedAndFilteredRules[0];
  }, [sortedAndFilteredRules, selectedRuleId]);

  const filteredItemsets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return result.frequentItemsets.filter((itemset) => {
      if (itemsetLengthFilter !== 'all' && itemset.length !== itemsetLengthFilter) {
        return false;
      }
      if (!q) return true;
      return itemset.items.some((item) => item.toLowerCase().includes(q));
    });
  }, [result.frequentItemsets, itemsetLengthFilter, searchQuery]);

  const scatterRules = useMemo(() => sortedAndFilteredRules.slice(0, 120), [sortedAndFilteredRules]);

  const scatterChartConfig = useMemo<ChartConfiguration<'bubble'>>(
    () => ({
      type: 'bubble',
      data: {
        datasets: [
          {
            label: 'Association Rules',
            data: scatterRules.map((r) => ({
              x: Number((r.support * 100).toFixed(2)),
              y: Number((r.confidence * 100).toFixed(1)),
              r: Math.max(5, Math.min(16, r.lift * 1.4)),
            })),
            backgroundColor: scatterRules.map((r) =>
              activeRule?.id === r.id
                ? 'rgba(180, 83, 9, 0.95)'
                : r.lift >= 3.0
                ? 'rgba(37, 99, 235, 0.72)'
                : 'rgba(234, 179, 8, 0.72)'
            ),
            borderColor: scatterRules.map((r) =>
              activeRule?.id === r.id ? '#0f172a' : 'rgba(15, 23, 42, 0.25)'
            ),
            borderWidth: scatterRules.map((r) => (activeRule?.id === r.id ? 2 : 1)),
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (_event, elements) => {
          if (elements && elements.length > 0) {
            const idx = elements[0].index;
            const clicked = scatterRules[idx];
            if (clicked) {
              setSelectedRuleId(clicked.id);
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0f172a',
            padding: 10,
            callbacks: {
              title: (items) => {
                const idx = items[0]?.dataIndex ?? 0;
                const rule = scatterRules[idx];
                if (!rule) return '';
                return `${rule.antecedents.join(' + ')} → ${rule.consequents.join(' + ')}`;
              },
              label: (ctx) => {
                const rule = scatterRules[ctx.dataIndex];
                if (!rule) return '';
                return ` Support: ${(rule.support * 100).toFixed(2)}% · Confidence: ${(
                  rule.confidence * 100
                ).toFixed(1)}% · Lift: ${rule.lift.toFixed(2)}x`;
              },
            },
          },
        },
        scales: {
          x: {
            title: {
              display: true,
              text: 'Support (%)',
              font: { size: 11, weight: 'bold' },
              color: '#64748b',
            },
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 } },
          },
          y: {
            title: {
              display: true,
              text: 'Confidence (%)',
              font: { size: 11, weight: 'bold' },
              color: '#64748b',
            },
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 } },
          },
        },
      },
    }),
    [scatterRules, activeRule]
  );

  const handleExportRulesCsv = () => {
    const header =
      'Antecedents,Consequents,AntecedentSupport,ConsequentSupport,Support,Confidence,Lift,Leverage,Conviction,Strategy,Interpretation';
    const escape = (val: string | number) => {
      const s = String(val);
      return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = sortedAndFilteredRules.map((r) =>
      [
        r.antecedents.join(' | '),
        r.consequents.join(' | '),
        r.antecedentSupport.toFixed(4),
        r.consequentSupport.toFixed(4),
        r.support.toFixed(4),
        r.confidence.toFixed(4),
        r.lift.toFixed(4),
        r.leverage.toFixed(5),
        r.conviction.toFixed(2),
        r.actionType,
        r.interpretation,
      ]
        .map(escape)
        .join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'retailiq_association_rules.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyPreset = (minSupport: number, minConfidence: number, minLift: number) => {
    const next = {
      ...draftConfig,
      minSupport,
      minConfidence,
      minLift,
    };
    setDraftConfig(next);
    onFitModel(next);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Apriori Workbench &amp; Association Rules
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            <span>{result.totalBaskets.toLocaleString()} transaction baskets</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>{result.frequentItemsets.length.toLocaleString()} frequent itemsets</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>{result.rules.length.toLocaleString()} rules generated in {result.executionTimeMs}ms</span>
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportRulesCsv}
            disabled={sortedAndFilteredRules.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export Rules CSV
          </button>
        </div>
      </div>

      {/* Active Model Run Record */}
      <section className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
          <span className="font-semibold text-slate-900">
            Model: Apriori Association Mining (Unsupervised)
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">Run #{modelRunNumber}</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {result.totalBaskets.toLocaleString()} baskets × {uniqueProductCount} binary SKU features
          </span>
        </div>
        <div className="font-mono tabular-nums text-slate-500">
          Fitted settings: Support {(config.minSupport * 100).toFixed(1)}% · Conf {(config.minConfidence * 100).toFixed(0)}% · Lift {config.minLift.toFixed(1)}x · MaxLen {config.maxLen}
        </div>
      </section>

      {/* Parameter Configuration Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between mb-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-amber-700" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">
              Algorithm Threshold Configuration
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyPreset(0.02, 0.3, 1.1)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              Broad (2% / 30%)
            </button>
            <button
              type="button"
              onClick={() => applyPreset(0.03, 0.4, 1.2)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              Balanced (3% / 40%)
            </button>
            <button
              type="button"
              onClick={() => applyPreset(0.04, 0.55, 1.8)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              High Precision (4% / 55%)
            </button>
            <button
              type="button"
              onClick={() => onFitModel(draftConfig)}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hasPendingChanges
                  ? 'text-slate-950 bg-yellow-400 hover:bg-yellow-500 ring-2 ring-yellow-500/30'
                  : 'text-slate-950 bg-yellow-400 hover:bg-yellow-500'
              }`}
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {hasPendingChanges ? 'Fit Apriori Model (Apply)' : 'Fit Apriori Model'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="min-support" className="font-medium text-slate-700">
                Minimum Support
              </label>
              <span className="font-mono tabular-nums font-semibold text-amber-700">
                {(draftConfig.minSupport * 100).toFixed(1)}%
              </span>
            </div>
            <input
              id="min-support"
              type="range"
              min={0.01}
              max={0.15}
              step={0.005}
              value={draftConfig.minSupport}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, minSupport: parseFloat(e.target.value) })
              }
              className="w-full accent-yellow-500 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums mt-1">
              <span>1.0%</span>
              <span>Min {Math.max(1, Math.ceil(draftConfig.minSupport * result.totalBaskets))} baskets</span>
              <span>15.0%</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="min-confidence" className="font-medium text-slate-700">
                Minimum Confidence
              </label>
              <span className="font-mono tabular-nums font-semibold text-amber-700">
                {(draftConfig.minConfidence * 100).toFixed(0)}%
              </span>
            </div>
            <input
              id="min-confidence"
              type="range"
              min={0.15}
              max={0.9}
              step={0.05}
              value={draftConfig.minConfidence}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, minConfidence: parseFloat(e.target.value) })
              }
              className="w-full accent-yellow-500 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums mt-1">
              <span>15%</span>
              <span>P(B | A)</span>
              <span>90%</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="min-lift" className="font-medium text-slate-700">
                Minimum Lift
              </label>
              <span className="font-mono tabular-nums font-semibold text-blue-700">
                {draftConfig.minLift.toFixed(1)}x
              </span>
            </div>
            <input
              id="min-lift"
              type="range"
              min={1.0}
              max={5.0}
              step={0.2}
              value={draftConfig.minLift}
              onChange={(e) =>
                setDraftConfig({ ...draftConfig, minLift: parseFloat(e.target.value) })
              }
              className="w-full accent-blue-600 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums mt-1">
              <span>1.0x</span>
              <span>&gt;1.0 = Positive</span>
              <span>5.0x</span>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Max Itemset Length
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {[2, 3, 4].map((len) => (
                <button
                  key={len}
                  type="button"
                  onClick={() => setDraftConfig({ ...draftConfig, maxLen: len })}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    draftConfig.maxLen === len
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {len} items
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-1.5">
              L1: {result.itemsetCountsByLength[1] ?? 0} · L2: {result.itemsetCountsByLength[2] ?? 0} · L3: {result.itemsetCountsByLength[3] ?? 0}
            </p>
          </div>
        </div>
      </section>

      {/* Scatter Plot + Rule Decision Support Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Support vs. Confidence Matrix
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Bubble radius scales with Lift. Click any rule point to inspect its retail strategy.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="text-blue-700 font-medium">Blue: Lift &ge; 3.0x</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 font-medium">Yellow: Lift &lt; 3.0x</span>
            </div>
          </div>
          {scatterRules.length > 0 ? (
            <div className="flex-1">
              <ChartCanvas
                config={scatterChartConfig}
                heightClass="h-72"
                ariaLabel="Association Rules Support vs Confidence Scatter Chart"
              />
            </div>
          ) : (
            <div className="flex-1 min-h-64 flex flex-col items-center justify-center text-center p-6 border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
              <p className="text-sm font-medium text-slate-700">
                No association rules match these thresholds
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Lower minimum support or confidence above, or apply the Broad preset to discover more product relationships.
              </p>
              <button
                type="button"
                onClick={() => applyPreset(0.02, 0.3, 1.1)}
                className="mt-3 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors cursor-pointer"
              >
                Apply Broad Thresholds
              </button>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          {activeRule ? (
            <>
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>Selected Rule Insight</span>
                  <span className="font-medium text-slate-700">
                    {activeRule.strengthLabel} Association · {activeRule.actionType}
                  </span>
                </div>

                <div className="mt-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500 font-medium">If customer buys</div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">
                    {activeRule.antecedents.join(' + ')}
                  </div>
                  <div className="my-2 flex items-center gap-2 text-xs text-amber-700 font-semibold">
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Also likely to buy</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-950">
                    {activeRule.consequents.join(' + ')}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  <div className="p-2.5 rounded-md border border-slate-200">
                    <div className="text-[11px] text-slate-500">Support</div>
                    <div className="mt-0.5 text-sm font-semibold font-mono tabular-nums text-slate-900">
                      {(activeRule.support * 100).toFixed(2)}%
                    </div>
                  </div>
                  <div className="p-2.5 rounded-md border border-slate-200">
                    <div className="text-[11px] text-slate-500">Confidence</div>
                    <div className="mt-0.5 text-sm font-semibold font-mono tabular-nums text-amber-700">
                      {(activeRule.confidence * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-2.5 rounded-md border border-slate-200">
                    <div className="text-[11px] text-slate-500">Lift</div>
                    <div className="mt-0.5 text-sm font-semibold font-mono tabular-nums text-blue-700">
                      {activeRule.lift.toFixed(2)}x
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-slate-800">Pattern Interpretation</div>
                    <p className="mt-0.5 text-slate-600 leading-relaxed">
                      {activeRule.interpretation}
                    </p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-800">Recommended Retail Action</div>
                    <p className="mt-0.5 text-slate-600 leading-relaxed">
                      {activeRule.recommendedAction}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Leverage: {activeRule.leverage.toFixed(4)} · Conviction: {activeRule.conviction.toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => onSendToRecommender(activeRule.antecedents)}
                  className="px-3 py-1.5 text-xs font-semibold text-amber-950 bg-yellow-100 hover:bg-yellow-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Simulate in Recommender
                </button>
              </div>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center py-8">
              <p className="text-sm font-medium text-slate-700">No Rule Selected</p>
              <p className="text-xs text-slate-500 mt-1">
                Adjust thresholds so at least one association rule is discovered.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Model Fitting, Evaluation Check & Limitations */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          <div className="md:pr-4">
            <h2 className="text-xs font-semibold text-amber-700">
              Unsupervised Fit &amp; Setting Rationale
            </h2>
            <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
              Apriori mines co-occurrence structure directly from unlabeled binary baskets. Setting <span className="font-mono text-slate-900">minSupport = {(config.minSupport * 100).toFixed(1)}%</span> requires at least <span className="font-mono text-slate-900">{Math.max(1, Math.ceil(config.minSupport * result.totalBaskets))}</span> orders per combination, pruning one-off noise while keeping niche bundles.
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:px-5">
            <h2 className="text-xs font-semibold text-amber-700">
              Evaluation Check Interpretation
            </h2>
            <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
              {result.rules.length > 0 ? (
                <>
                  All <span className="font-mono text-slate-900">{result.rules.length}</span> retained rules exceed <span className="font-mono text-slate-900">{config.minLift.toFixed(1)}x</span> Lift (up to <span className="font-mono text-slate-900">{result.rules[0].lift.toFixed(2)}x</span>), confirming items co-occur significantly more often than independent chance rather than solely from popularity.
                </>
              ) : (
                <>
                  Zero rules passed the current Confidence (<span className="font-mono text-slate-900">{(config.minConfidence * 100).toFixed(0)}%</span>) and Lift (<span className="font-mono text-slate-900">{config.minLift.toFixed(1)}x</span>) gates. Lower thresholds above to inspect weaker candidate associations.
                </>
              )}
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:pl-5">
            <h2 className="text-xs font-semibold text-amber-700">
              Methodological Limitations
            </h2>
            <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
              Association rules identify co-purchase correlation, not direct causation. Binary encoding ignores item quantities per basket, and rare specialty SKUs appearing below <span className="font-mono text-slate-900">{(config.minSupport * 100).toFixed(1)}%</span> support are pruned during downward closure.
            </p>
          </div>
        </div>
      </section>

      {/* Rules & Itemsets Data Grid */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setTableMode('rules')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tableMode === 'rules'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Association Rules ({sortedAndFilteredRules.length})
            </button>
            <button
              type="button"
              onClick={() => setTableMode('itemsets')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tableMode === 'itemsets'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Frequent Itemsets ({filteredItemsets.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by product name..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-yellow-500/25 focus:border-yellow-500 w-56"
              />
            </div>

            {tableMode === 'rules' ? (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">Sort:</span>
                <select
                  value={sortMetric}
                  onChange={(e) => setSortMetric(e.target.value as SortMetric)}
                  aria-label="Sort association rules by"
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-yellow-500 cursor-pointer"
                >
                  <option value="lift">Highest Lift</option>
                  <option value="confidence">Highest Confidence</option>
                  <option value="support">Highest Support</option>
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">Size:</span>
                <select
                  value={String(itemsetLengthFilter)}
                  onChange={(e) =>
                    setItemsetLengthFilter(
                      e.target.value === 'all' ? 'all' : Number(e.target.value)
                    )
                  }
                  aria-label="Filter itemsets by item count"
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-yellow-500 cursor-pointer"
                >
                  <option value="all">All Sizes</option>
                  <option value="1">1-Item Sets</option>
                  <option value="2">2-Item Pairs</option>
                  <option value="3">3-Item Triples</option>
                  <option value="4">4-Item Sets</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {tableMode === 'rules' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Antecedent (If Bought)</th>
                  <th className="py-2.5 px-4 font-medium">Consequent (Recommended)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Support</th>
                  <th className="py-2.5 px-4 font-medium text-right">Confidence</th>
                  <th className="py-2.5 px-4 font-medium text-right">Lift</th>
                  <th className="py-2.5 px-4 font-medium">Retail Strategy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedAndFilteredRules.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No association rules match your current filters.
                    </td>
                  </tr>
                ) : (
                  sortedAndFilteredRules.slice(0, 80).map((rule) => {
                    const isSelected = activeRule?.id === rule.id;
                    return (
                      <tr
                        key={rule.id}
                        onClick={() => setSelectedRuleId(rule.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-yellow-50/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-medium text-slate-900 max-w-xs">
                          <div className="truncate" title={rule.antecedents.join(' + ')}>
                            {rule.antecedents.join(' + ')}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-950 max-w-xs">
                          <div className="truncate" title={rule.consequents.join(' + ')}>
                            {rule.consequents.join(' + ')}
                          </div>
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
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Size</th>
                  <th className="py-2.5 px-4 font-medium">Frequent Product Combination</th>
                  <th className="py-2.5 px-4 font-medium text-right">Basket Count</th>
                  <th className="py-2.5 px-4 font-medium text-right">Support</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItemsets.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500">
                      No frequent itemsets match your search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredItemsets.slice(0, 100).map((itemset) => (
                    <tr key={itemset.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {itemset.length}-item
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {itemset.items.join(' + ')}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {itemset.supportCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-amber-700 whitespace-nowrap">
                        {(itemset.support * 100).toFixed(2)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
