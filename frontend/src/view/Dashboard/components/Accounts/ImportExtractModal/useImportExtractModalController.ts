import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { transactionsService } from '../../../../../services/transactionsService';
import type { StatementBank } from '../../../../../services/transactionsService/importStatement';
import { useDashboard } from '../../DasboardContext/useDashboard';
import {
  parseNubankCsvStatement,
  statementFileError,
  statementFileKind,
  type StatementRow,
} from './parseStatement';

function apiErrorMessage(error: unknown) {
  if (isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string' && message.trim()) return message;
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  }
  return 'Não consegui importar este extrato.';
}

export function useImportExtractModalController(onClose: () => void) {
  const { accountBeingEdited, closeEditAccountModal, showTransactionsPeriod } = useDashboard();
  const queryClient = useQueryClient();

  const [bank, setBank] = useState<StatementBank>('NUBANK');
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<StatementRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);

  const { isPending, mutateAsync: importStatement } = useMutation({
    mutationFn: transactionsService.importStatement,
  });

  const isPdf = file ? statementFileKind(file) === 'pdf' : false;
  const canImport =
    Boolean(file) &&
    Boolean(accountBeingEdited?.id) &&
    !error &&
    !isReading &&
    (rows.length > 0 || isPdf);
  const incomeCount = rows.filter((row) => row.type === 'INCOME').length;
  const expenseCount = rows.filter((row) => row.type === 'EXPENSE').length;
  const previewSummary = [
    incomeCount === 1 ? '1 receita' : incomeCount > 1 ? `${incomeCount} receitas` : null,
    expenseCount === 1 ? '1 despesa' : expenseCount > 1 ? `${expenseCount} despesas` : null,
  ].filter(Boolean).join(' e ');

  function resetFile() {
    setFile(null);
    setRows([]);
    setError(null);
  }

  async function readFile(nextFile: File) {
    const fileError = statementFileError(nextFile);
    setRows([]);
    setFile(nextFile);

    if (fileError) {
      setError(fileError);
      return;
    }

    setIsReading(true);
    setError(null);

    try {
      if (statementFileKind(nextFile) === 'pdf') {
        setRows([]);
        return;
      }

      const text = await nextFile.text();
      const parsed = parseNubankCsvStatement(text);
      setRows(parsed);
      if (parsed.length === 0) {
        setError('Não encontrei lançamentos neste CSV da Nubank.');
      }
    } catch {
      setError('Não consegui ler este arquivo.');
    } finally {
      setIsReading(false);
    }
  }

  async function handleImport() {
    if (!canImport || !file || !accountBeingEdited?.id) {
      setError(file ? error ?? 'Escolha um extrato válido.' : 'Escolha o arquivo do extrato.');
      return;
    }

    try {
      const result = await importStatement({
        bankAccountId: accountBeingEdited.id,
        bank,
        file,
      });

      await queryClient.invalidateQueries({ queryKey: ['transactions'] });
      await queryClient.invalidateQueries({ queryKey: ['bankAccounts'] });
      showTransactionsPeriod(result.month, result.year);

      if (result.importedCount === 0) {
        toast.success(
          result.skippedCount === 1
            ? 'O lançamento deste extrato já estava na conta.'
            : 'Os lançamentos deste extrato já estavam na conta.',
        );
      } else {
        const parts = [
          result.incomeCount === 1 ? '1 receita' : result.incomeCount > 1 ? `${result.incomeCount} receitas` : null,
          result.expenseCount === 1 ? '1 despesa' : result.expenseCount > 1 ? `${result.expenseCount} despesas` : null,
        ].filter(Boolean);
        const importedLabel = parts.join(' e ');
        const verb = result.importedCount === 1 ? 'importada' : 'importadas';

        toast.success(
          result.skippedCount > 0
            ? `${importedLabel} ${verb}. ${result.skippedCount} já existiam.`
            : `${importedLabel} ${verb}.`,
        );
      }

      onClose();
      closeEditAccountModal();
    } catch (importError) {
      const message = apiErrorMessage(importError);
      setError(message);
      toast.error(message);
    }
  }

  return {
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
  };
}
