import { TransactionType } from '../../transactions/entities/Transaction';
import { ImportedTransaction } from '../entities/imported-transaction';

const REQUIRED_HEADERS = ['data', 'valor', 'identificador', 'descricao'] as const;

export function parseNubankCsv(text: string): ImportedTransaction[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new Error('The statement file is empty.');
  }

  const headers = splitCsvLine(lines[0]).map(normalizeHeader);
  const indexes = resolveHeaderIndexes(headers);
  const transactions: ImportedTransaction[] = [];

  for (let lineNumber = 1; lineNumber < lines.length; lineNumber += 1) {
    const cells = splitCsvLine(lines[lineNumber]);
    transactions.push(parseRow(cells, indexes, lineNumber + 1));
  }

  if (transactions.length === 0) {
    throw new Error('The statement file has no transactions.');
  }

  return transactions;
}

function resolveHeaderIndexes(headers: string[]) {
  const indexes = {
    date: headers.indexOf('data'),
    value: headers.indexOf('valor'),
    externalId: headers.indexOf('identificador'),
    name: headers.indexOf('descricao'),
  };

  const missing = REQUIRED_HEADERS.filter((header) => !headers.includes(header));
  if (missing.length > 0) {
    throw new Error(
      'Invalid Nubank CSV. Expected columns: Data, Valor, Identificador, Descrição.',
    );
  }

  return indexes;
}

function parseRow(
  cells: string[],
  indexes: { date: number; value: number; externalId: number; name: number },
  lineNumber: number,
): ImportedTransaction {
  const rawDate = cells[indexes.date]?.trim() ?? '';
  const rawValue = cells[indexes.value]?.trim() ?? '';
  const rawName = cells[indexes.name]?.trim() ?? '';
  const externalId = cells[indexes.externalId]?.trim() ?? '';

  const date = parseNubankCsvDate(rawDate);
  if (!date) {
    throw new Error(`Invalid date on line ${lineNumber}.`);
  }

  const signedAmount = parseNubankCsvAmount(rawValue);
  if (signedAmount === null || signedAmount === 0) {
    throw new Error(`Invalid amount on line ${lineNumber}.`);
  }

  if (!rawName) {
    throw new Error(`Missing description on line ${lineNumber}.`);
  }

  return {
    name: rawName,
    value: Math.abs(signedAmount),
    date,
    type: signedAmount < 0 ? TransactionType.EXPENSE : TransactionType.INCOME,
    externalId: externalId || undefined,
  };
}

function normalizeHeader(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function parseNubankCsvDate(value: string): Date | null {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) {
    return null;
  }

  return buildStatementDate(Number(match[3]), Number(match[2]), Number(match[1]));
}

function parseNubankCsvAmount(value: string): number | null {
  const normalized = value.replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }

  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  cells.push(current.trim());
  return cells;
}

export function buildStatementDate(year: number, month: number, day: number): Date | null {
  // Noon UTC keeps the statement calendar day stable in Brazil (UTC-3)
  // and inside the existing UTC month window used by GET /transactions.
  const date = new Date(Date.UTC(year, month - 1, day, 12));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}
