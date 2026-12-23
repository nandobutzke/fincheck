export interface StatementRow {
  date: string;
  description: string;
  amount: number;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = ['ofx', 'csv', 'pdf'] as const;

export type StatementKind = typeof ACCEPTED_EXTENSIONS[number];

export function statementKind(fileName: string): StatementKind | null {
  const extension = fileName.split('.').pop()?.toLowerCase();
  if (extension === 'ofx' || extension === 'csv' || extension === 'pdf') return extension;
  return null;
}

export function statementFileError(file: File): string | null {
  if (!statementKind(file.name)) {
    return 'Use um extrato em OFX, CSV ou PDF.';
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

  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;

  const digits = trimmed.replace(/\D/g, '');
  if (/^(19|20)\d{6}/.test(digits)) {
    return `${digits.slice(6, 8)}/${digits.slice(4, 6)}/${digits.slice(0, 4)}`;
  }

  return trimmed;
}

function parseAmount(value: string) {
  const trimmed = value.trim().replace(/\s/g, '');
  if (!trimmed) return null;

  const negative = trimmed.startsWith('-') || trimmed.startsWith('(');
  const normalized = trimmed
    .replace(/[R$\s()-]/g, '')
    .replace(/\.(?=\d{3}(?:\D|$))/g, '')
    .replace(',', '.');
  const amount = Number(normalized);
  if (!Number.isFinite(amount)) return null;
  return negative ? -Math.abs(amount) : amount;
}

function splitCsvLine(line: string, delimiter: string) {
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
    } else if (char === delimiter && !quoted) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  cells.push(current.trim());
  return cells;
}

function headerIndex(headers: string[], names: string[]) {
  return headers.findIndex((header) => names.includes(header));
}

function normalizeHeader(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function parseCsvStatement(text: string): StatementRow[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const delimiter = (lines[0]?.match(/;/g)?.length ?? 0) >= (lines[0]?.match(/,/g)?.length ?? 0) ? ';' : ',';
  const firstCells = splitCsvLine(lines[0] ?? '', delimiter).map(normalizeHeader);
  const dateIndex = headerIndex(firstCells, ['data', 'date', 'dtposted']);
  const descriptionIndex = headerIndex(firstCells, ['descricao', 'description', 'historico', 'memo', 'nome', 'name']);
  const amountIndex = headerIndex(firstCells, ['valor', 'amount', 'trnamt']);
  const hasHeader = dateIndex >= 0 && amountIndex >= 0;
  const rows = hasHeader ? lines.slice(1) : lines;

  return rows.flatMap((line) => {
    const cells = splitCsvLine(line, delimiter);
    const date = cells[hasHeader ? dateIndex : 0] ?? '';
    const description = cells[hasHeader ? (descriptionIndex >= 0 ? descriptionIndex : 1) : 1] ?? '';
    const amountCell = cells[hasHeader ? amountIndex : 2] ?? '';
    const amount = parseAmount(amountCell);
    if (!date || amount === null) return [];
    return [{
      date: formatStatementDate(date),
      description: description || 'Lançamento',
      amount,
    }];
  });
}

function ofxValue(block: string, tag: string) {
  const match = block.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i'));
  return match?.[1]?.trim() ?? '';
}

export function parseOfxStatement(text: string): StatementRow[] {
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  return blocks.flatMap((block) => {
    const date = ofxValue(block, 'DTPOSTED');
    const amount = parseAmount(ofxValue(block, 'TRNAMT'));
    const description = ofxValue(block, 'MEMO') || ofxValue(block, 'NAME') || 'Lançamento';
    if (!date || amount === null) return [];
    return [{
      date: formatStatementDate(date),
      description,
      amount,
    }];
  });
}
