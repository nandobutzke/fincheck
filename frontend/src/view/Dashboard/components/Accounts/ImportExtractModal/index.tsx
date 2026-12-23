import { useId, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { Cross2Icon, UploadIcon } from '@radix-ui/react-icons';
import { Modal } from '../../../../components/Modal';
import { Button } from '../../../../components/Button';
import { useDashboard } from '../../DasboardContext/useDashboard';
import { formatCurrency } from '../../../../../utils/formatCurrency';
import cn from '../../../../../utils/cn';
import {
  parseCsvStatement,
  parseOfxStatement,
  statementFileError,
  statementKind,
  type StatementRow,
} from './parseStatement';

const PREVIEW_LIMIT = 6;

interface ImportExtractModalProps {
  open: boolean;
  onClose(): void;
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ImportExtractModal({ open, onClose }: ImportExtractModalProps) {
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { accountBeingEdited } = useDashboard();

  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<StatementRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  const kind = file ? statementKind(file.name) : null;
  const canImport = Boolean(file) && !error && !isReading && (kind === 'pdf' || rows.length > 0);

  function resetFile() {
    setFile(null);
    setRows([]);
    setError(null);
    setReviewed(false);
    if (inputRef.current) inputRef.current.value = '';
  }

  async function readFile(nextFile: File) {
    const fileError = statementFileError(nextFile);
    setReviewed(false);
    setRows([]);
    setFile(nextFile);

    if (fileError) {
      setError(fileError);
      return;
    }

    const nextKind = statementKind(nextFile.name);
    if (nextKind === 'pdf') {
      setError(null);
      return;
    }

    setIsReading(true);
    setError(null);

    try {
      const text = await nextFile.text();
      const parsed = nextKind === 'ofx' ? parseOfxStatement(text) : parseCsvStatement(text);
      setRows(parsed);
      if (parsed.length === 0) {
        setError('Não encontrei lançamentos neste arquivo.');
      }
    } catch {
      setError('Não consegui ler este arquivo.');
    } finally {
      setIsReading(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0];
    if (nextFile) void readFile(nextFile);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    const nextFile = event.dataTransfer.files[0];
    if (nextFile) void readFile(nextFile);
  }

  function handleImport() {
    if (!canImport) {
      setError(file ? error ?? 'Escolha um extrato válido.' : 'Escolha o arquivo do extrato.');
      return;
    }
    setReviewed(true);
  }

  const previewRows = rows.slice(0, PREVIEW_LIMIT);
  const hiddenCount = Math.max(rows.length - previewRows.length, 0);

  return (
    <Modal open={open} onClose={onClose} title="Importar extrato">
      <div className="max-h-[70vh] overflow-y-auto pr-1">
      <div>
        <span className="text-lg tracking-[-1px] font-bold text-gray-800">Conta</span>
        <p className="mt-2 rounded-2xl bg-gray-200 p-2 text-gray-800 [overflow-wrap:anywhere]">
          {accountBeingEdited?.name}
        </p>
      </div>

      <div className="mt-8">
        <label
          htmlFor={inputId}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={cn(
            'flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-6 text-center focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-teal-900',
            isDragging ? 'border-teal-900 bg-teal-50' : 'border-gray-400 bg-gray-50',
            error && 'border-red-900',
          )}
        >
          <UploadIcon className="h-6 w-6 text-teal-900" aria-hidden="true" />
          <span className="text-sm font-medium tracking-[-0.5px] text-gray-800">
            Escolher arquivo do extrato
          </span>
          <span className="text-xs tracking-[-0.5px] text-gray-600">
            OFX, CSV ou PDF, até 5 MB
          </span>
          <input
            ref={inputRef}
            id={inputId}
            name="extract"
            type="file"
            accept=".ofx,.csv,.pdf,application/pdf,text/csv"
            className="sr-only"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={handleFileChange}
          />
        </label>
      </div>

      {file && (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-2xl bg-gray-50 px-3 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium tracking-[-0.5px] text-gray-800 [overflow-wrap:anywhere]">
              {file.name}
            </p>
            <p className="text-xs text-gray-600">{formatFileSize(file.size)}</p>
          </div>
          <button
            type="button"
            aria-label={`Remover ${file.name}`}
            onClick={resetFile}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-800 hover:bg-gray-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <Cross2Icon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {isReading && (
        <p role="status" className="mt-4 text-sm tracking-[-0.5px] text-gray-600">
          Lendo o arquivo…
        </p>
      )}

      {error && (
        <p id={errorId} role="alert" className="mt-4 text-sm tracking-[-0.5px] text-red-900 [overflow-wrap:anywhere]">
          {error}
        </p>
      )}

      {kind === 'pdf' && file && !error && (
        <p className="mt-4 text-sm tracking-[-0.5px] text-gray-600">
          O PDF fica selecionado para esta conta. A lista de lançamentos aparece nos arquivos OFX e CSV.
        </p>
      )}

      {rows.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-medium tracking-[-0.5px] text-gray-800">
            {rows.length === 1 ? '1 lançamento encontrado' : `${rows.length} lançamentos encontrados`}
          </p>
          <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto">
            {previewRows.map((row, index) => (
              <li
                key={`${row.date}-${row.description}-${index}`}
                className="flex items-start justify-between gap-3 rounded-2xl bg-gray-50 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm tracking-[-0.5px] text-gray-800 [overflow-wrap:anywhere]">
                    {row.description}
                  </p>
                  <p className="text-xs text-gray-600">{row.date}</p>
                </div>
                <span className={cn(
                  'shrink-0 text-sm font-medium tracking-[-0.5px]',
                  row.amount < 0 ? 'text-red-900' : 'text-teal-900',
                )}
                >
                  {formatCurrency(row.amount)}
                </span>
              </li>
            ))}
          </ul>
          {hiddenCount > 0 && (
            <p className="mt-2 text-xs text-gray-600">
              {hiddenCount === 1 ? 'Mais 1 lançamento neste arquivo.' : `Mais ${hiddenCount} lançamentos neste arquivo.`}
            </p>
          )}
        </div>
      )}

      {reviewed && (
        <p role="status" className="mt-4 text-sm tracking-[-0.5px] text-teal-900">
          {kind === 'pdf'
            ? 'PDF conferido para esta conta.'
            : rows.length === 1
              ? '1 lançamento conferido neste extrato.'
              : `${rows.length} lançamentos conferidos neste extrato.`}
        </p>
      )}

      <Button
        type="button"
        className="mt-8 w-full"
        disabled={!canImport}
        onClick={handleImport}
      >
        Importar
      </Button>
      </div>
    </Modal>
  );
}
