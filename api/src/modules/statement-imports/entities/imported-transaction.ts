import { TransactionType } from '../../transactions/entities/Transaction';

export interface ImportedTransaction {
  name: string;
  value: number;
  date: Date;
  type: TransactionType;
  externalId?: string;
}
