import { httpClient } from "../httpClient";

export type StatementBank = 'NUBANK' | 'INTER' | 'XP' | 'ITAU';

export interface ImportStatementParams {
  bankAccountId: string;
  bank: StatementBank;
  file: File;
}

export interface ImportStatementResult {
  importedCount: number;
  skippedCount: number;
  incomeCount: number;
  expenseCount: number;
  month: number;
  year: number;
}

export async function importStatement(params: ImportStatementParams) {
  const formData = new FormData();
  formData.append('bankAccountId', params.bankAccountId);
  formData.append('bank', params.bank);
  formData.append('file', params.file);

  const { data } = await httpClient.post<ImportStatementResult>('/statement-imports', formData);

  return data;
}
