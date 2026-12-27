export interface StatementRow {
  id: string;
  date: string;
  description: string;
  amount: number;
  type: 'INCOME' | 'EXPENSE';
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function statementFileKind(file: File): 'csv' | 'pdf' | null {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'csv' || file.type === 'text/csv') return 'csv';
  if (extension === 'pdf' || file.type === 'application/pdf') return 'pdf';
  return null;
}

export function statementFileError(file: File): string | null {
  if (!statementFileKind(file)) {
    return 'Use o extrato da conta Nubank em CSV ou PDF.';
  }
  if (file.size === 0) {
    return 'O arquivo está vazio.';
  }
  if (file.size > MAX_FILE_BYTES) {
    return 'O arquivo passa de 5 MB.';
  }
  return null;
}

function formatStatementDate(value: string) {
  const trimmed = value.trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) return trimmed;
  return trimmed;
}

function parseAmount(value: string) {
  const normalized = value.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

function splitCsvLine(line: string) {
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

function normalizeHeader(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function parseNubankCsvStatement(text: string): StatementRow[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const headers = splitCsvLine(lines[0] ?? '').map(normalizeHeader);
  const dateIndex = headers.indexOf('data');
  const amountIndex = headers.indexOf('valor');
  const descriptionIndex = headers.indexOf('descricao');
  const idIndex = headers.indexOf('identificador');

  if (dateIndex < 0 || amountIndex < 0 || descriptionIndex < 0 || idIndex < 0) {
    return [];
  }

  return lines.slice(1).flatMap((line, index) => {
    const cells = splitCsvLine(line);
    const date = cells[dateIndex] ?? '';
    const description = cells[descriptionIndex] ?? '';
    const amount = parseAmount(cells[amountIndex] ?? '');
    const id = cells[idIndex] ?? '';
    if (!date || amount === null) return [];
    return [{
      id: `${id || `${date}-${description}-${amount}`}-${index}`,
      date: formatStatementDate(date),
      description: description || 'Lançamento',
      amount,
      type: amount < 0 ? 'EXPENSE' : 'INCOME',
    }];
  });
}
