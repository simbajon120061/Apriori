import { useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, RotateCcw, Upload } from 'lucide-react';
import { getOnlineRetailSampleRows, rowsToCsvString } from '../data/onlineRetailDataset';
import { AprioriConfig, PreparedDataset } from '../types/retail';

interface DatasetValidationViewProps {
  dataset: PreparedDataset;
  aprioriConfig: AprioriConfig;
  uploadError: string | null;
  uploadSuccessMessage: string | null;
  onCsvTextSubmitted: (csvText: string, fileName: string) => void;
  onResetDefaultDataset: () => void;
}

type AuditTab = 'baskets' | 'excluded' | 'colab';

export function DatasetValidationView({
  dataset,
  aprioriConfig,
  uploadError,
  uploadSuccessMessage,
  onCsvTextSubmitted,
  onResetDefaultDataset,
}: DatasetValidationViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AuditTab>('baskets');

  const topBinaryColumns = useMemo(
    () => dataset.products.slice(0, 6).map((p) => p.description),
    [dataset.products]
  );

  const handleFile = (file: File | undefined) => {
    setLocalError(null);
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.csv') && file.type !== 'text/csv') {
      setLocalError(
        `Unsupported file format ("${file.name}"). Please upload a valid .csv transaction file.`
      );
      return;
    }

    if (file.size === 0) {
      setLocalError('The selected file is 0 bytes. Please choose a non-empty retail CSV file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      onCsvTextSubmitted(content, file.name);
    };
    reader.onerror = () => {
      setLocalError('Unable to read the uploaded file. Please verify file permissions and try again.');
    };
    reader.readAsText(file);
  };

  const handleDownloadSampleCsv = () => {
    const sampleRows = getOnlineRetailSampleRows();
    const csv = rowsToCsvString(sampleRows, 500);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'online_retail_sample_500.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCleanBaskets = () => {
    const header = 'InvoiceNo,CustomerID,Country,InvoiceDate,ItemCount,TotalQuantity,TotalValue,Items';
    const escape = (v: string | number) => {
      const s = String(v);
      return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = dataset.baskets.map((b) =>
      [
        b.invoiceNo,
        b.customerId,
        b.country,
        b.invoiceDate,
        b.items.length,
        b.totalQuantity,
        b.totalValue.toFixed(2),
        b.items.join(' | '),
      ]
        .map(escape)
        .join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'retailiq_cleaned_baskets.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSimulateInvalidCsv = () => {
    setLocalError(null);
    const brokenCsv = `OrderCode,ItemTitle,Cost\n1001,Sample Mug,4.50\n1002,Sample Plate,6.00`;
    onCsvTextSubmitted(brokenCsv, 'invalid_schema_test.csv');
  };

  const handleLoadValidSampleCsv = () => {
    setLocalError(null);
    const sampleRows = getOnlineRetailSampleRows();
    const csv = rowsToCsvString(sampleRows, 500);
    onCsvTextSubmitted(csv, 'online_retail_valid_500.csv');
  };

  const displayedError = localError || uploadError;
  const pythonSnippet = `# ==========================================
# RetailIQ: Apriori Market Basket Analysis
# ==========================================
import pandas as pd
import matplotlib.pyplot as plt
from mlxtend.frequent_patterns import apriori, association_rules

# 1. Load dataset (upload online_retail.csv or online_retail_sample_500.csv in Colab)
df_raw = pd.read_csv("online_retail.csv")
print(f"Raw records: {len(df_raw):,}")

# 2. Validate eligible purchase transactions (drop cancellations, nulls, <= 0 qty/price)
df_clean = df_raw.copy()
df_clean = df_clean[~df_clean["InvoiceNo"].astype(str).str.startswith("C")]
df_clean = df_clean.dropna(subset=["CustomerID", "Description", "StockCode"])
df_clean["Description"] = df_clean["Description"].astype(str).str.strip()
df_clean = df_clean[(df_clean["Quantity"] > 0) & (df_clean["UnitPrice"] > 0)]
print(f"Eligible purchase rows: {len(df_clean):,} | Excluded: {len(df_raw) - len(df_clean):,}")

# 3. Group by InvoiceNo & binary-encode (1 = present, 0 = absent); exclude labels (Country, CustomerID)
basket = (
    df_clean.groupby(["InvoiceNo", "Description"])["Quantity"]
    .sum()
    .unstack()
    .fillna(0)
    .applymap(lambda x: True if x > 0 else False)
)
print(f"Prepared basket matrix: {basket.shape[0]} orders x {basket.shape[1]} SKU features")

# 4. Fit unsupervised Apriori model & extract Support, Confidence, Lift rules
frequent_itemsets = apriori(
    basket,
    min_support=${aprioriConfig.minSupport.toFixed(3)},
    max_len=${aprioriConfig.maxLen},
    use_colnames=True
)
rules = association_rules(
    frequent_itemsets,
    metric="confidence",
    min_threshold=${aprioriConfig.minConfidence.toFixed(2)}
)
rules = rules[rules["lift"] >= ${aprioriConfig.minLift.toFixed(1)}].sort_values(
    ["lift", "confidence"], ascending=False
).reset_index(drop=True)

# 5. Display Support, Confidence, and Lift results
results_table = rules[["antecedents", "consequents", "support", "confidence", "lift", "leverage", "conviction"]].copy()
results_table["antecedents"] = results_table["antecedents"].apply(lambda x: ", ".join(sorted(list(x))))
results_table["consequents"] = results_table["consequents"].apply(lambda x: ", ".join(sorted(list(x))))
print(f"Frequent itemsets: {len(frequent_itemsets)} | Association rules: {len(results_table)}")
display(results_table.head(15))

# 6. Plot Support vs. Confidence vs. Lift (Blue: Lift >= 3.0x, Yellow: Lift < 3.0x)
fig, axes = plt.subplots(1, 2, figsize=(14, 5))
top_items = df_clean.groupby("Description")["InvoiceNo"].nunique().sort_values(ascending=True).tail(10)
axes[0].barh(top_items.index, top_items.values, color="#eab308")
axes[0].set_title("Top 10 Frequently Purchased Products")
axes[0].set_xlabel("Purchase Baskets")

colors = ["#2563eb" if l >= 3.0 else "#eab308" for l in results_table["lift"]]
axes[1].scatter(results_table["support"] * 100, results_table["confidence"] * 100,
                s=results_table["lift"] * 22, c=colors, alpha=0.75, edgecolors="#0f172a")
axes[1].set_title("Support vs. Confidence (Blue: Lift >= 3.0x | Yellow: Lift < 3.0x)")
axes[1].set_xlabel("Support (%)")
axes[1].set_ylabel("Confidence (%)")
plt.tight_layout()
plt.show()`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Dataset Upload, Validation &amp; Basket Matrix
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Import a retail CSV matching the Online Retail schema or inspect how transactions are cleaned and binary-encoded.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Sample CSV (500 rows)
          </button>
          {!dataset.isDefaultDataset && (
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                onResetDefaultDataset();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Restore 6,000-Record Dataset
            </button>
          )}
        </div>
      </div>

      {/* Upload Dropzone & Error/Success Alerts */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
            isDragging
              ? 'border-yellow-500 bg-yellow-50/70'
              : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <FileSpreadsheet className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="mt-2.5 text-sm font-semibold text-slate-900">
            Upload Retail Transaction CSV
          </h2>
          <p className="mt-1 text-xs text-slate-500 max-w-xl mx-auto">
            Required attributes: <span className="font-mono text-slate-700">InvoiceNo, StockCode, Description, Quantity, InvoiceDate, UnitPrice, CustomerID, Country</span>. Invalid rows and canceled invoices (<span className="font-mono">C...</span>) are filtered automatically.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Select CSV File
            </button>
            <button
              type="button"
              onClick={handleDownloadCleanBaskets}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export Cleaned Baskets
            </button>
            <button
              type="button"
              onClick={handleSimulateInvalidCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Test Invalid CSV
            </button>
          </div>
        </div>

        {displayedError && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 p-4 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold">Dataset Validation Failed</div>
                <p className="mt-0.5 leading-relaxed">{displayedError}</p>
                <p className="mt-1.5 text-red-800">
                  <span className="font-semibold">How to correct:</span> Ensure your CSV header includes <span className="font-mono">InvoiceNo, Description, Quantity</span> (plus optional <span className="font-mono">StockCode, UnitPrice, CustomerID, Country</span>) and contains at least 5 valid non-canceled orders.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLoadValidSampleCsv}
              className="px-3 py-1.5 text-xs font-medium text-white bg-red-800 hover:bg-red-900 rounded-md transition-colors whitespace-nowrap shrink-0 self-start cursor-pointer"
            >
              Load Valid 500-Row CSV
            </button>
          </div>
        )}

        {uploadSuccessMessage && !displayedError && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="font-semibold">Dataset Loaded &amp; Validated</div>
              <p className="mt-0.5">{uploadSuccessMessage}</p>
            </div>
          </div>
        )}
      </section>

      {/* Audit & Matrix Preview Tabs */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setActiveTab('baskets')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'baskets'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Binary Basket Matrix ({dataset.baskets.length.toLocaleString()})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('excluded')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'excluded'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Excluded Invalid Rows ({dataset.validation.excludedRowCount.toLocaleString()})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('colab')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'colab'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Python / MLxtend Verification
            </button>
          </div>

          <span className="text-xs text-slate-500 tabular-nums">
            Source: {dataset.sourceName}
          </span>
        </div>

        {activeTab === 'baskets' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">InvoiceNo</th>
                  <th className="py-2.5 px-4 font-medium">Country</th>
                  <th className="py-2.5 px-4 font-medium text-right">Items</th>
                  {topBinaryColumns.map((col) => (
                    <th
                      key={col}
                      title={col}
                      className="py-2.5 px-3 font-medium text-center max-w-[130px] truncate"
                    >
                      {col.length > 16 ? `${col.slice(0, 15)}…` : col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.baskets.slice(0, 25).map((basket) => {
                  const itemSet = new Set(basket.items);
                  return (
                    <tr key={basket.invoiceNo} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {basket.invoiceNo}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {basket.country}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {basket.items.length}
                      </td>
                      {topBinaryColumns.map((col) => {
                        const present = itemSet.has(col);
                        return (
                          <td
                            key={col}
                            className={`py-2.5 px-3 text-center font-mono tabular-nums ${
                              present ? 'font-semibold text-amber-800 bg-yellow-50/70' : 'text-slate-300'
                            }`}
                          >
                            {present ? '1' : '0'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'excluded' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Row</th>
                  <th className="py-2.5 px-4 font-medium">InvoiceNo</th>
                  <th className="py-2.5 px-4 font-medium">Description</th>
                  <th className="py-2.5 px-4 font-medium text-right">Qty</th>
                  <th className="py-2.5 px-4 font-medium text-right">Price</th>
                  <th className="py-2.5 px-4 font-medium">CustomerID</th>
                  <th className="py-2.5 px-4 font-medium">Exclusion Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.excludedSample.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      Zero invalid records detected in this dataset.
                    </td>
                  </tr>
                ) : (
                  dataset.excludedSample.map((row) => (
                    <tr key={`${row.rowNumber}-${row.InvoiceNo}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                        #{row.rowNumber}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900">
                        {row.InvoiceNo}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 max-w-xs truncate">
                        {row.Description}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.Quantity}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.UnitPrice}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                        {row.CustomerID}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-red-700 whitespace-nowrap">
                        {row.Reason}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'colab' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                Run this script in Google Colab with <span className="font-mono text-slate-800">pandas</span> and <span className="font-mono text-slate-800">mlxtend</span> to cross-verify frequent itemsets, support, confidence, and lift values under your exact fitted parameters.
              </p>
              <button
                type="button"
                onClick={() => {
                  const notebook = {
                    nbformat: 4,
                    nbformat_minor: 5,
                    metadata: {
                      kernelspec: {
                        display_name: 'Python 3',
                        language: 'python',
                        name: 'python3',
                      },
                      language_info: { name: 'python' },
                    },
                    cells: [
                      {
                        cell_type: 'markdown',
                        metadata: {},
                        source: [
                          '# RetailIQ: Apriori-Based Retail Product Recommendation & Decision Support\n',
                          '**Method:** Unsupervised Association Rule Mining (Apriori)\n',
                          '**Dataset:** Online Retail Business Dataset (Umerkk12, Kaggle)\n',
                          '**Unit of Observation:** Completed Customer Order Basket (`InvoiceNo`)',
                        ],
                      },
                      {
                        cell_type: 'code',
                        execution_count: null,
                        metadata: {},
                        outputs: [],
                        source: [
                          '!pip install -q mlxtend pandas matplotlib\n\n',
                          ...pythonSnippet.split('\n').map((line, i, arr) =>
                            i < arr.length - 1 ? `${line}\n` : line
                          ),
                        ],
                      },
                    ],
                  };
                  const blob = new Blob([JSON.stringify(notebook, null, 2)], {
                    type: 'application/x-ipynb+json;charset=utf-8;',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'RetailIQ_Apriori_Verification.ipynb';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download Colab Notebook (.ipynb)
              </button>
            </div>
            <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
              <code>{pythonSnippet}</code>
            </pre>
          </div>
        )}
      </section>
    </div>
  );
}
