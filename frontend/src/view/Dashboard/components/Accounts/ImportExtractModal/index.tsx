import { useId, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { Cross2Icon, UploadIcon } from '@radix-ui/react-icons';
import { Modal } from '../../../../components/Modal';
import { Button } from '../../../../components/Button';
import { Select } from '../../../../components/Select';
import { formatCurrency } from '../../../../../utils/formatCurrency';
import cn from '../../../../../utils/cn';
import { useDashboard } from '../../DasboardContext/useDashboard';
import { useImportExtractModalController } from './useImportExtractModalController';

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
  const [isDragging, setIsDragging] = useState(false);
  const {
    accountBeingEdited,
    bank,
    setBank,
    file,
    rows,
    error,
    isReading,
    isPending,
    isPdf,
    canImport,
    previewSummary,
    resetFile,
    readFile,
    handleImport,
  } = useImportExtractModalController(onClose);
  const { areValuesVisible } = useDashboard();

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

  function handleResetFile() {
    resetFile();
    if (inputRef.current) inputRef.current.value = '';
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
        <Select
          placeholder="Banco"
          value={bank}
          onChange={(value) => setBank(value as typeof bank)}
          options={[{ value: 'NUBANK', label: 'Nubank' }]}
        />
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
            'flex min-h-20 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed px-3 py-3 text-center transition-colors',
            'hover:border-teal-900 hover:bg-teal-50',
            'focus-within:border-teal-900 focus-within:bg-teal-50 focus-within:outline-none focus-within:ring-2 focus-within:ring-inset focus-within:ring-teal-900',
            isDragging ? 'border-teal-900 bg-teal-50' : 'border-gray-400 bg-gray-50',
            error && 'border-red-900 hover:border-red-900 focus-within:border-red-900 focus-within:ring-red-900',
          )}
        >
          <UploadIcon className="h-5 w-5 text-teal-900" aria-hidden="true" />
          <span className="text-sm font-medium tracking-[-0.5px] text-gray-800">
            Escolher arquivo do extrato
          </span>
          <span className="text-xs tracking-[-0.5px] text-gray-600">
            CSV ou PDF da conta Nubank, até 5 MB
          </span>
          <input
            ref={inputRef}
            id={inputId}
            name="extract"
            type="file"
            accept=".csv,text/csv,.pdf,application/pdf"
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
            onClick={handleResetFile}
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

      {isPdf && file && !error && (
        <p role="status" className="mt-4 text-sm tracking-[-0.5px] text-gray-600">
          O PDF será lido na importação. Cada lançamento vira uma receita ou despesa nesta conta.
        </p>
      )}

      {rows.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-medium tracking-[-0.5px] text-gray-800">
            {rows.length === 1 ? '1 lançamento encontrado' : `${rows.length} lançamentos encontrados`}
          </p>
          {previewSummary && (
            <p className="mt-1 text-xs tracking-[-0.5px] text-gray-600">
              {previewSummary}
            </p>
          )}
          <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto">
            {previewRows.map((row) => (
              <li
                key={row.id}
                className="flex items-start justify-between gap-3 rounded-2xl bg-gray-50 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm tracking-[-0.5px] text-gray-800 [overflow-wrap:anywhere]">
                    {row.description}
                  </p>
                  <p className="text-xs text-gray-600">
                    {row.date} · {row.type === 'EXPENSE' ? 'Despesa' : 'Receita'}
                  </p>
                </div>
                <span className={cn(
                  'shrink-0 text-sm font-medium tracking-[-0.5px]',
                  !areValuesVisible && 'blur-sm',
                  row.type === 'EXPENSE' ? 'text-red-900' : 'text-teal-900',
                )}
                >
                  {row.type === 'EXPENSE' ? '-' : '+'} {formatCurrency(Math.abs(row.amount))}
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

      <Button
        type="button"
        className="mt-8 w-full"
        disabled={!canImport}
        isPending={isPending}
        onClick={() => void handleImport()}
      >
        Importar
      </Button>
      </div>
    </Modal>
  );
}
