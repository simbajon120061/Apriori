import { RawTransactionRow } from '../types/retail';

export interface CsvParseResult {
  ok: boolean;
  rows: RawTransactionRow[];
  error?: string;
}

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const cleanText = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < cleanText.length; i++) {
    const char = cleanText[i];
    const nextChar = cleanText[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\r' && nextChar === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell !== '')) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
        i++;
      } else if (char === '\n' || char === '\r') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell !== '')) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[\s_-]+/g, '');
}

const COLUMN_ALIASES: Record<string, string[]> = {
  InvoiceNo: ['invoiceno', 'invoicenumber', 'invoice', 'transactionid', 'orderid', 'basketid'],
  StockCode: ['stockcode', 'sku', 'productid', 'itemcode', 'code'],
  Description: ['description', 'productname', 'itemname', 'product', 'item', 'productdescription'],
  Quantity: ['quantity', 'qty', 'count', 'units'],
  InvoiceDate: ['invoicedate', 'date', 'orderdate', 'transactiondate', 'timestamp'],
  UnitPrice: ['unitprice', 'price', 'priceperunit', 'amount'],
  CustomerID: ['customerid', 'customer', 'clientid', 'userid'],
  Country: ['country', 'region', 'market', 'location'],
};

export function parseRetailCsv(csvText: string): CsvParseResult {
  if (!csvText || !csvText.trim()) {
    return {
      ok: false,
      rows: [],
      error: 'The uploaded file is empty. Please upload a CSV file containing retail transaction rows.',
    };
  }

  const matrix = parseCsvLines(csvText);
  if (matrix.length < 2) {
    return {
      ok: false,
      rows: [],
      error: 'The CSV file must include a header row and at least one transaction record.',
    };
  }

  const rawHeaders = matrix[0].map(normalizeHeader);
  const colIndex: Partial<Record<keyof typeof COLUMN_ALIASES, number>> = {};

  (Object.keys(COLUMN_ALIASES) as Array<keyof typeof COLUMN_ALIASES>).forEach((canonical) => {
    const aliases = COLUMN_ALIASES[canonical];
    const idx = rawHeaders.findIndex((h) => aliases.includes(h));
    if (idx !== -1) {
      colIndex[canonical] = idx;
    }
  });

  // Require core fields needed for retail transaction validation & basket formation
  const missingRequired: string[] = [];
  if (colIndex.InvoiceNo === undefined) missingRequired.push('InvoiceNo');
  if (colIndex.Description === undefined && colIndex.StockCode === undefined) {
    missingRequired.push('Description (or StockCode)');
  }
  if (colIndex.Quantity === undefined) missingRequired.push('Quantity');

  if (missingRequired.length > 0) {
    return {
      ok: false,
      rows: [],
      error: `Invalid dataset schema. Missing required column(s): ${missingRequired.join(', ')}. Expected Online Retail format: InvoiceNo, StockCode, Description, Quantity, InvoiceDate, UnitPrice, CustomerID, Country.`,
    };
  }

  const parsedRows: RawTransactionRow[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i];
    const getVal = (key: keyof typeof COLUMN_ALIASES, fallback = '') => {
      const idx = colIndex[key];
      if (idx === undefined || idx >= row.length) return fallback;
      return row[idx] ?? fallback;
    };

    parsedRows.push({
      rowNumber: i + 1,
      InvoiceNo: getVal('InvoiceNo'),
      StockCode: getVal('StockCode', 'N/A'),
      Description: getVal('Description'),
      Quantity: getVal('Quantity'),
      InvoiceDate: getVal('InvoiceDate', 'N/A'),
      UnitPrice: colIndex.UnitPrice !== undefined ? getVal('UnitPrice') : '1.00',
      CustomerID: colIndex.CustomerID !== undefined ? getVal('CustomerID') : 'GUEST',
      Country: colIndex.Country !== undefined ? getVal('Country', 'Unspecified') || 'Unspecified' : 'Unspecified',
    });
  }

  return {
    ok: true,
    rows: parsedRows,
  };
}
