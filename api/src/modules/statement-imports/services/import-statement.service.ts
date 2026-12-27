import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CategoriesRepository } from 'src/shared/database/repositories/categories.repository';
import { TransactionsRepository } from 'src/shared/database/repositories/transactions.repository';
import { ValidateBankAccountOwnershipService } from '../../bank-accounts/services/validate-bank-account-ownership.service';
import { TransactionType } from '../../transactions/entities/Transaction';
import { TransactionsService } from '../../transactions/services/transactions.service';
import { ImportStatementDto } from '../dto/import-statement.dto';
import { ImportedTransaction } from '../entities/imported-transaction';
import { StatementFile } from '../entities/statement-file';
import { StatementImporterRegistry } from '../importers/statement-importer.registry';

@Injectable()
export class ImportStatementService {
  constructor(
    private readonly statementImporterRegistry: StatementImporterRegistry,
    private readonly validateBankAccountOwnershipService: ValidateBankAccountOwnershipService,
    private readonly categoriesRepo: CategoriesRepository,
    private readonly transactionsRepo: TransactionsRepository,
    private readonly transactionsService: TransactionsService,
  ) {}

  async import(userId: string, dto: ImportStatementDto, file: StatementFile) {
    if (!file) {
      throw new BadRequestException('Statement file is required.');
    }

    await this.validateBankAccountOwnershipService.validate(userId, dto.bankAccountId);

    const importer = this.statementImporterRegistry.getImporter(dto.bank);

    let importedTransactions: ImportedTransaction[];
    try {
      importedTransactions = await importer.import(file);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid statement file.';
      throw new BadRequestException(message);
    }

    this.validateImportedTransactions(importedTransactions);

    const uniqueTransactions = this.deduplicateImportedTransactions(importedTransactions);
    const transactionsToCreate = await this.excludeAlreadyImported(
      userId,
      dto.bankAccountId,
      uniqueTransactions,
    );

    const skippedCount = importedTransactions.length - transactionsToCreate.length;
    const period = this.statementPeriod(uniqueTransactions);

    if (transactionsToCreate.length === 0) {
      return {
        importedCount: 0,
        skippedCount,
        incomeCount: 0,
        expenseCount: 0,
        month: period.month,
        year: period.year,
        transactions: [],
      };
    }

    const defaultCategories = await this.getDefaultCategories(userId);

    const created = await this.transactionsService.createMany(
      userId,
      dto.bankAccountId,
      transactionsToCreate.map((transaction) => ({
        categoryId:
          transaction.type === TransactionType.INCOME
            ? defaultCategories.incomeId
            : defaultCategories.expenseId,
        name: transaction.name,
        value: transaction.value,
        date: transaction.date.toISOString(),
        type: transaction.type,
      })),
    );

    return {
      importedCount: created.length,
      skippedCount,
      incomeCount: created.filter((transaction) => transaction.type === TransactionType.INCOME).length,
      expenseCount: created.filter((transaction) => transaction.type === TransactionType.EXPENSE).length,
      month: period.month,
      year: period.year,
      transactions: created,
    };
  }

  private statementPeriod(transactions: ImportedTransaction[]) {
    const latest = transactions.reduce(
      (current, transaction) =>
        transaction.date.getTime() > current.getTime() ? transaction.date : current,
      transactions[0].date,
    );

    return {
      month: latest.getUTCMonth(),
      year: latest.getUTCFullYear(),
    };
  }

  private validateImportedTransactions(transactions: ImportedTransaction[]) {
    if (transactions.length === 0) {
      throw new BadRequestException('The statement file has no transactions.');
    }

    for (const transaction of transactions) {
      const isValidDate = transaction.date instanceof Date && !Number.isNaN(transaction.date.getTime());
      const isValidType =
        transaction.type === TransactionType.INCOME ||
        transaction.type === TransactionType.EXPENSE;

      if (!transaction.name?.trim() || !(transaction.value > 0) || !isValidDate || !isValidType) {
        throw new BadRequestException('The statement file contains invalid transactions.');
      }
    }
  }

  private deduplicateImportedTransactions(transactions: ImportedTransaction[]) {
    const seenFingerprints = new Set<string>();
    const unique: ImportedTransaction[] = [];

    for (const transaction of transactions) {
      const fingerprint = this.fingerprint(transaction);
      if (seenFingerprints.has(fingerprint)) {
        continue;
      }

      seenFingerprints.add(fingerprint);
      unique.push(transaction);
    }

    return unique;
  }

  private async excludeAlreadyImported(
    userId: string,
    bankAccountId: string,
    transactions: ImportedTransaction[],
  ) {
    const dates = transactions.map((transaction) => transaction.date.getTime());
    const existing = await this.transactionsRepo.findMany({
      where: {
        userId,
        bankAccountId,
        date: {
          gte: new Date(Math.min(...dates)),
          lte: new Date(Math.max(...dates)),
        },
      },
    });

    const existingFingerprints = new Set(
      existing.map((transaction) =>
        this.fingerprint({
          name: transaction.name,
          value: transaction.value,
          date: transaction.date,
          type: transaction.type as TransactionType,
        }),
      ),
    );

    return transactions.filter(
      (transaction) => !existingFingerprints.has(this.fingerprint(transaction)),
    );
  }

  private fingerprint(transaction: {
    name: string;
    value: number;
    date: Date;
    type: TransactionType;
  }) {
    return [
      transaction.date.toISOString().slice(0, 10),
      transaction.type,
      transaction.value.toFixed(2),
      transaction.name.trim().toLowerCase(),
    ].join('|');
  }

  private async getDefaultCategories(userId: string) {
    const [incomeCategory, expenseCategory] = await Promise.all([
      this.categoriesRepo.findFirst({
        where: { userId, type: TransactionType.INCOME, icon: 'other' },
      }),
      this.categoriesRepo.findFirst({
        where: { userId, type: TransactionType.EXPENSE, icon: 'other' },
      }),
    ]);

    if (!incomeCategory || !expenseCategory) {
      throw new NotFoundException('Default category not found.');
    }

    return {
      incomeId: incomeCategory.id,
      expenseId: expenseCategory.id,
    };
  }
}
