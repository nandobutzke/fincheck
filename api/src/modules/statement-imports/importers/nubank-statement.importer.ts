import { Injectable } from '@nestjs/common';
import { BankType } from '../entities/bank-type';
import { ImportedTransaction } from '../entities/imported-transaction';
import { StatementFile } from '../entities/statement-file';
import { parseNubankCsv } from './nubank-csv.parser';
import { parseNubankPdf } from './nubank-pdf.parser';
import { StatementImporter } from './statement-importer';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

@Injectable()
export class NubankStatementImporter implements StatementImporter {
  readonly bank = BankType.NUBANK;

  async import(file: StatementFile): Promise<ImportedTransaction[]> {
    this.assertStatementFile(file);

    const extension = fileExtension(file);

    if (extension === 'pdf') {
      return parseNubankPdf(file.buffer);
    }

    const text = file.buffer.toString('utf8');
    return parseNubankCsv(text);
  }

  private assertStatementFile(file: StatementFile) {
    if (!file?.buffer?.length) {
      throw new Error('The statement file is empty.');
    }

    if (file.size > MAX_FILE_BYTES) {
      throw new Error('The statement file exceeds 5 MB.');
    }

    const extension = fileExtension(file);
    if (extension !== 'csv' && extension !== 'pdf') {
      throw new Error('Nubank statements must be a CSV or PDF file.');
    }
  }
}

function fileExtension(file: StatementFile) {
  const fromName = file.originalname.includes('.')
    ? file.originalname.split('.').pop()?.toLowerCase()
    : undefined;

  if (fromName) {
    return fromName;
  }

  if (file.mimetype === 'application/pdf') {
    return 'pdf';
  }

  if (file.mimetype === 'text/csv' || file.mimetype === 'application/vnd.ms-excel') {
    return 'csv';
  }

  return fromName;
}
