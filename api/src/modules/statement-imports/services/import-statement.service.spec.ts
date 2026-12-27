import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CategoriesRepository } from 'src/shared/database/repositories/categories.repository';
import { TransactionsRepository } from 'src/shared/database/repositories/transactions.repository';
import { ValidateBankAccountOwnershipService } from '../../bank-accounts/services/validate-bank-account-ownership.service';
import { TransactionType } from '../../transactions/entities/Transaction';
import { TransactionsService } from '../../transactions/services/transactions.service';
import { BankType } from '../entities/bank-type';
import { StatementFile } from '../entities/statement-file';
import { NubankStatementImporter } from '../importers/nubank-statement.importer';
import { StatementImporter } from '../importers/statement-importer';
import { StatementImporterRegistry } from '../importers/statement-importer.registry';
import { STATEMENT_IMPORTERS } from '../importers/statement-importers.token';
import { ImportStatementService } from './import-statement.service';

function csvFile(content: string): StatementFile {
  const buffer = Buffer.from(content, 'utf8');
  return {
    buffer,
    originalname: 'nubank.csv',
    mimetype: 'text/csv',
    size: buffer.length,
  };
}

const NUBANK_CSV = [
  'Data,Valor,Identificador,Descrição',
  '05/10/2026,4500.00,6a1f-income,Transferência recebida',
  '07/10/2026,-89.90,6a2c-expense,Pagamento de boleto',
].join('\n');

describe('ImportStatementService', () => {
  let service: ImportStatementService;
  const validateBankAccountOwnershipService = { validate: jest.fn() };
  const categoriesRepo = { findFirst: jest.fn() };
  const transactionsRepo = { findMany: jest.fn() };
  const transactionsService = { createMany: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        ImportStatementService,
        StatementImporterRegistry,
        NubankStatementImporter,
        {
          provide: STATEMENT_IMPORTERS,
          useFactory: (...importers: StatementImporter[]) => importers,
          inject: [NubankStatementImporter],
        },
        { provide: ValidateBankAccountOwnershipService, useValue: validateBankAccountOwnershipService },
        { provide: CategoriesRepository, useValue: categoriesRepo },
        { provide: TransactionsRepository, useValue: transactionsRepo },
        { provide: TransactionsService, useValue: transactionsService },
      ],
    }).compile();

    service = moduleRef.get(ImportStatementService);

    validateBankAccountOwnershipService.validate.mockResolvedValue(undefined);
    transactionsRepo.findMany.mockResolvedValue([]);
    categoriesRepo.findFirst.mockImplementation(({ where }) => {
      if (where.type === TransactionType.INCOME) {
        return Promise.resolve({ id: 'income-other' });
      }
      return Promise.resolve({ id: 'expense-other' });
    });
    transactionsService.createMany.mockImplementation((_userId, _accountId, items) =>
      Promise.resolve(items.map((item, index) => ({ id: `tx-${index}`, ...item }))),
    );
  });

  it('imports Nubank rows through TransactionsService.createMany', async () => {
    const result = await service.import(
      'user-1',
      { bankAccountId: 'account-1', bank: BankType.NUBANK },
      csvFile(NUBANK_CSV),
    );

    expect(validateBankAccountOwnershipService.validate).toHaveBeenCalledWith('user-1', 'account-1');
    expect(transactionsService.createMany).toHaveBeenCalledWith('user-1', 'account-1', [
      {
        categoryId: 'income-other',
        name: 'Transferência recebida',
        value: 4500,
        date: new Date(Date.UTC(2026, 9, 5, 12)).toISOString(),
        type: TransactionType.INCOME,
      },
      {
        categoryId: 'expense-other',
        name: 'Pagamento de boleto',
        value: 89.9,
        date: new Date(Date.UTC(2026, 9, 7, 12)).toISOString(),
        type: TransactionType.EXPENSE,
      },
    ]);
    expect(result.importedCount).toBe(2);
    expect(result.skippedCount).toBe(0);
    expect(result.incomeCount).toBe(1);
    expect(result.expenseCount).toBe(1);
    expect(result.month).toBe(9);
    expect(result.year).toBe(2026);
  });

  it('skips transactions that already exist on the account', async () => {
    transactionsRepo.findMany.mockResolvedValue([
      {
        name: 'Pagamento de boleto',
        value: 89.9,
        date: new Date(Date.UTC(2026, 9, 7, 12)),
        type: TransactionType.EXPENSE,
      },
    ]);

    const result = await service.import(
      'user-1',
      { bankAccountId: 'account-1', bank: BankType.NUBANK },
      csvFile(NUBANK_CSV),
    );

    expect(transactionsService.createMany).toHaveBeenCalledWith('user-1', 'account-1', [
      {
        categoryId: 'income-other',
        name: 'Transferência recebida',
        value: 4500,
        date: new Date(Date.UTC(2026, 9, 5, 12)).toISOString(),
        type: TransactionType.INCOME,
      },
    ]);
    expect(result.importedCount).toBe(1);
    expect(result.skippedCount).toBe(1);
  });

  it('rejects an unsupported bank', async () => {
    await expect(
      service.import(
        'user-1',
        { bankAccountId: 'account-1', bank: BankType.ITAU },
        csvFile(NUBANK_CSV),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('keeps a Pix reversal that shares the original Identificador', async () => {
    const csv = [
      'Data,Valor,Identificador,Descrição',
      '11/11/2026,-195.00,shared-id,Transferência enviada pelo Pix',
      '11/11/2026,195.00,shared-id,Estorno - Transferência enviada pelo Pix',
    ].join('\n');

    const result = await service.import(
      'user-1',
      { bankAccountId: 'account-1', bank: BankType.NUBANK },
      csvFile(csv),
    );

    expect(transactionsService.createMany).toHaveBeenCalledWith('user-1', 'account-1', [
      {
        categoryId: 'expense-other',
        name: 'Transferência enviada pelo Pix',
        value: 195,
        date: new Date(Date.UTC(2026, 10, 11, 12)).toISOString(),
        type: TransactionType.EXPENSE,
      },
      {
        categoryId: 'income-other',
        name: 'Estorno - Transferência enviada pelo Pix',
        value: 195,
        date: new Date(Date.UTC(2026, 10, 11, 12)).toISOString(),
        type: TransactionType.INCOME,
      },
    ]);
    expect(result.importedCount).toBe(2);
    expect(result.skippedCount).toBe(0);
  });

  it('rejects a malformed file', async () => {
    await expect(
      service.import(
        'user-1',
        { bankAccountId: 'account-1', bank: BankType.NUBANK },
        csvFile('foo,bar\n1,2'),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a missing file', async () => {
    await expect(
      service.import(
        'user-1',
        { bankAccountId: 'account-1', bank: BankType.NUBANK },
        undefined as unknown as StatementFile,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('propagates account ownership failures', async () => {
    validateBankAccountOwnershipService.validate.mockRejectedValue(
      new NotFoundException('Bank account not found.'),
    );

    await expect(
      service.import(
        'user-1',
        { bankAccountId: 'account-1', bank: BankType.NUBANK },
        csvFile(NUBANK_CSV),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
