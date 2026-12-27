import { BankType } from '../entities/bank-type';
import { ImportedTransaction } from '../entities/imported-transaction';
import { StatementFile } from '../entities/statement-file';

export interface StatementImporter {
  readonly bank: BankType;
  import(file: StatementFile): Promise<ImportedTransaction[]>;
}
