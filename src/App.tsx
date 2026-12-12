import { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Database,
  GitBranch,
  Menu,
  ShoppingBag,
  Upload,
  X,
} from 'lucide-react';
import { AprioriWorkbenchView } from './components/AprioriWorkbenchView';
import { DatasetValidationView } from './components/DatasetValidationView';
import { OverviewView } from './components/OverviewView';
import { RecommenderView } from './components/RecommenderView';
import { getOnlineRetailSampleRows } from './data/onlineRetailDataset';
import { prepareRetailDataset, runAprioriAnalysis } from './lib/apriori';
import { parseRetailCsv } from './lib/csvParser';
import { AprioriConfig, NavTab, PreparedDataset } from './types/retail';

const DEFAULT_CONFIG: AprioriConfig = {
  minSupport: 0.03,
  minConfidence: 0.4,
  minLift: 1.2,
  maxLen: 3,
};

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof BarChart3 }[] = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'apriori', label: 'Apriori Workbench', icon: GitBranch },
  { id: 'recommender', label: 'Recommender', icon: ShoppingBag },
  { id: 'dataset', label: 'Dataset & Audit', icon: Database },
];

export default function App() {
  const defaultDataset = useMemo<PreparedDataset>(() => {
    const raw = getOnlineRetailSampleRows();
    const res = prepareRetailDataset(
      raw,
      'Online Retail Dataset (Umerkk12 Schema)',
      '6,000 transaction records · 8 attributes',
      true
    );
    if (!res.ok || !res.dataset) {
      throw new Error(res.error ?? 'Failed to initialize default dataset.');
    }
    return res.dataset;
  }, []);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dataset, setDataset] = useState<PreparedDataset>(defaultDataset);
  const [aprioriConfig, setAprioriConfig] = useState<AprioriConfig>(DEFAULT_CONFIG);
  const [modelRunNumber, setModelRunNumber] = useState<number>(1);
  const [cartItems, setCartItems] = useState<string[]>([
    'GREEN REGENCY TEACUP AND SAUCER',
  ]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccessMessage, setUploadSuccessMessage] = useState<string | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  const aprioriResult = useMemo(
    () => runAprioriAnalysis(dataset.baskets, aprioriConfig),
    [dataset.baskets, aprioriConfig]
  );

  const handleFitAprioriModel = (nextConfig: AprioriConfig) => {
    setAprioriConfig(nextConfig);
    setModelRunNumber((n) => n + 1);
  };

  const handleCsvTextSubmitted = (csvText: string, fileName: string) => {
    setUploadError(null);
    setUploadSuccessMessage(null);

    const parsed = parseRetailCsv(csvText);
    if (!parsed.ok) {
      setUploadError(parsed.error ?? 'Unable to parse the CSV file.');
      setActiveTab('dataset');
      return;
    }

    const prepared = prepareRetailDataset(
      parsed.rows,
      fileName,
      `${parsed.rows.length.toLocaleString()} raw rows imported`,
      false
    );

    if (!prepared.ok || !prepared.dataset) {
      setUploadError(prepared.error ?? 'Dataset validation failed.');
      setActiveTab('dataset');
      return;
    }

    setDataset(prepared.dataset);
    setModelRunNumber((n) => n + 1);
    const nextDefaultCart =
      prepared.dataset.products.length > 0
        ? [prepared.dataset.products[0].description]
        : [];
    setCartItems(nextDefaultCart);
    setUploadSuccessMessage(
      `Imported "${fileName}": ${prepared.dataset.validation.validRowCount.toLocaleString()} valid rows organized into ${prepared.dataset.validation.uniqueInvoices.toLocaleString()} transaction baskets (${prepared.dataset.validation.excludedRowCount.toLocaleString()} invalid rows excluded).`
    );
  };

  const handleResetDefaultDataset = () => {
    setDataset(defaultDataset);
    setAprioriConfig(DEFAULT_CONFIG);
    setModelRunNumber((n) => n + 1);
    setCartItems(['GREEN REGENCY TEACUP AND SAUCER']);
    setUploadError(null);
    setUploadSuccessMessage('Restored the 6,000-record Online Retail baseline dataset.');
  };

  const handleQuickCsvUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setUploadError(
        `Unsupported file format ("${file.name}"). Please upload a valid .csv transaction file.`
      );
      setActiveTab('dataset');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      handleCsvTextSubmitted(content, file.name);
      setActiveTab('dataset');
    };
    reader.readAsText(file);
  };

  const handleSendToRecommender = (items: string[]) => {
    setCartItems(items);
    setActiveTab('recommender');
  };

  const currentNavLabel =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            RetailIQ
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-yellow-100 text-slate-950 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-amber-700' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2 text-xs text-slate-500">
          <div className="font-medium text-slate-700 truncate" title={dataset.sourceName}>
            {dataset.sourceName}
          </div>
          <div className="font-mono tabular-nums">
            {dataset.validation.uniqueInvoices.toLocaleString()} baskets · {aprioriResult.rules.length} rules
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white h-full border-r border-slate-200 flex flex-col z-50">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold tracking-tight text-slate-900">
                RetailIQ
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-yellow-100 text-slate-950 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-amber-700' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="font-medium text-slate-500 whitespace-nowrap">RetailIQ</span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <input
              ref={quickFileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                handleQuickCsvUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => quickFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Upload CSV
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              dataset={dataset}
              aprioriConfig={aprioriConfig}
              aprioriResult={aprioriResult}
              modelRunNumber={modelRunNumber}
              onNavigateToRules={() => setActiveTab('apriori')}
              onNavigateToDataset={() => setActiveTab('dataset')}
            />
          )}

          {activeTab === 'apriori' && (
            <AprioriWorkbenchView
              config={aprioriConfig}
              onFitModel={handleFitAprioriModel}
              modelRunNumber={modelRunNumber}
              uniqueProductCount={dataset.validation.uniqueProducts}
              result={aprioriResult}
              onSendToRecommender={handleSendToRecommender}
            />
          )}

          {activeTab === 'recommender' && (
            <RecommenderView
              products={dataset.products}
              aprioriResult={aprioriResult}
              cartItems={cartItems}
              onCartChange={setCartItems}
              onNavigateToApriori={() => setActiveTab('apriori')}
            />
          )}

          {activeTab === 'dataset' && (
            <DatasetValidationView
              dataset={dataset}
              aprioriConfig={aprioriConfig}
              uploadError={uploadError}
              uploadSuccessMessage={uploadSuccessMessage}
              onCsvTextSubmitted={handleCsvTextSubmitted}
              onResetDefaultDataset={handleResetDefaultDataset}
            />
          )}
        </main>
      </div>
    </div>
  );
}
