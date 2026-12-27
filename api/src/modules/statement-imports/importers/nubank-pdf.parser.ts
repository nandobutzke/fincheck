import { TransactionType } from '../../transactions/entities/Transaction';
import { ImportedTransaction } from '../entities/imported-transaction';
import { buildStatementDate } from './nubank-csv.parser';

export interface NubankPdfTextItem {
  str: string;
  x: number;
  y: number;
  page: number;
}

const MONTHS: Record<string, number> = {
  JAN: 1,
  FEV: 2,
  MAR: 3,
  ABR: 4,
  MAI: 5,
  JUN: 6,
  JUL: 7,
  AGO: 8,
  SET: 9,
  OUT: 10,
  NOV: 11,
  DEZ: 12,
};

const DATE_PATTERN = /^(\d{2}) ([A-Z]{3}) (\d{4})$/;
const AMOUNT_PATTERN = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;
const TYPE_COLUMN_MAX_X = 240;
const AMOUNT_COLUMN_MIN_X = 450;
const ROW_Y_TOLERANCE = 2;

export async function parseNubankPdf(buffer: Buffer): Promise<ImportedTransaction[]> {
  const items = await extractNubankPdfTextItems(buffer);
  return parseNubankPdfItems(items);
}

export function parseNubankPdfItems(items: NubankPdfTextItem[]): ImportedTransaction[] {
  const rows = groupRows(items);
  const startIndex = rows.findIndex((row) => rowText(row).includes('Movimentações'));

  if (startIndex < 0) {
    throw new Error('Invalid Nubank PDF. Expected a checking-account statement.');
  }

  const transactions: ImportedTransaction[] = [];
  let currentDate: Date | null = null;
  let currentType: TransactionType | null = null;
  let current: {
    date: Date;
    type: TransactionType;
    movement: string;
    detail: string;
    value: number;
  } | null = null;

  const flush = () => {
    if (!current) {
      return;
    }

    const name = [current.movement, current.detail]
      .map((part) => part.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join(' - ')
      .replace(/ \/+/g, '/');

    if (!name || !(current.value > 0)) {
      throw new Error('The statement file contains invalid transactions.');
    }

    transactions.push({
      name,
      value: current.value,
      date: current.date,
      type: current.type,
    });
    current = null;
  };

  for (const row of rows.slice(startIndex + 1)) {
    const text = rowText(row);

    if (text.startsWith('O saldo líquido corresponde')) {
      break;
    }

    if (isSkippable(text)) {
      continue;
    }

    const date = parsePdfDate(row);
    if (date) {
      flush();
      currentDate = date;
    }

    if (text.includes('Total de entradas')) {
      flush();
      currentType = TransactionType.INCOME;
      continue;
    }

    if (text.includes('Total de saídas')) {
      flush();
      currentType = TransactionType.EXPENSE;
      continue;
    }

    const amountItem = findAmountItem(row);
    const typeText = columnText(row, (item) => item.x < TYPE_COLUMN_MAX_X && !DATE_PATTERN.test(item.str));
    const detailText = columnText(
      row,
      (item) => item.x >= TYPE_COLUMN_MAX_X && item.x < AMOUNT_COLUMN_MIN_X,
    );

    if (amountItem) {
      flush();

      if (!currentDate || !currentType) {
        throw new Error('Invalid Nubank PDF. A transaction is missing date or type.');
      }

      const value = parsePdfAmount(amountItem.str);
      if (value === null || value === 0) {
        throw new Error('Invalid amount in the Nubank PDF.');
      }

      current = {
        date: currentDate,
        type: currentType,
        movement: typeText,
        detail: detailText,
        value,
      };
      continue;
    }

    if (!current) {
      continue;
    }

    if (typeText) {
      current.movement = `${current.movement} ${typeText}`.trim();
    }

    if (detailText) {
      current.detail = `${current.detail} ${detailText}`.trim();
    }
  }

  flush();

  if (transactions.length === 0) {
    throw new Error('The statement file has no transactions.');
  }

  return transactions;
}

async function extractNubankPdfTextItems(buffer: Buffer): Promise<NubankPdfTextItem[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const document = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  }).promise;

  const items: NubankPdfTextItem[] = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();

    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) {
        continue;
      }

      items.push({
        str: item.str.trim(),
        x: item.transform[4],
        y: item.transform[5],
        page: pageNumber,
      });
    }
  }

  return items;
}

function groupRows(items: NubankPdfTextItem[]) {
  const rows: NubankPdfTextItem[][] = [];
  const sorted = [...items].sort(
    (left, right) => left.page - right.page || right.y - left.y || left.x - right.x,
  );

  for (const item of sorted) {
    const currentRow = rows[rows.length - 1];
    if (
      currentRow &&
      currentRow[0].page === item.page &&
      Math.abs(currentRow[0].y - item.y) <= ROW_Y_TOLERANCE
    ) {
      currentRow.push(item);
      currentRow.sort((left, right) => left.x - right.x);
      continue;
    }

    rows.push([item]);
  }

  return rows;
}

function rowText(row: NubankPdfTextItem[]) {
  return row.map((item) => item.str).join(' ');
}

function columnText(row: NubankPdfTextItem[], predicate: (item: NubankPdfTextItem) => boolean) {
  return row
    .filter(predicate)
    .map((item) => item.str)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findAmountItem(row: NubankPdfTextItem[]) {
  return [...row]
    .reverse()
    .find((item) => item.x >= AMOUNT_COLUMN_MIN_X && AMOUNT_PATTERN.test(item.str.replace(/\s/g, '')));
}

function parsePdfDate(row: NubankPdfTextItem[]) {
  const dateItem = row.find((item) => DATE_PATTERN.test(item.str));
  if (!dateItem) {
    return null;
  }

  const match = dateItem.str.match(DATE_PATTERN);
  if (!match) {
    return null;
  }

  const month = MONTHS[match[2]];
  if (!month) {
    return null;
  }

  return buildStatementDate(Number(match[3]), month, Number(match[1]));
}

function parsePdfAmount(value: string) {
  const normalized = value.replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }

  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

function isSkippable(text: string) {
  return (
    text.includes('VALORES EM R$') ||
    text.includes('CPF') ||
    /DE [A-Z]+ DE \d{4}/.test(text) ||
    text.startsWith('Tem alguma dúvida?') ||
    text.startsWith('metropolitanas)') ||
    text.startsWith('Caso a solução fornecida') ||
    text.startsWith('disponíveis em nubank.com.br') ||
    text.startsWith('Extrato gerado dia') ||
    /^\d+ de \d+$/.test(text)
  );
}
