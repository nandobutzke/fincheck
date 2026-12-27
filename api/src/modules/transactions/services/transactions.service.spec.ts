import { Test } from '@nestjs/testing';
import { PrismaService } from 'src/shared/database/prisma.service';
import { BankAccountsRepository } from 'src/shared/database/repositories/bankAccounts.repository';
import { CategoriesRepository } from 'src/shared/database/repositories/categories.repository';
import { TransactionsRepository } from 'src/shared/database/repositories/transactions.repository';
import { ValidateBankAccountOwnershipService } from '../../bank-accounts/services/validate-bank-account-ownership.service';
import { ValidateCategoryOwnershipService } from '../../categories/services/validate-category-ownership.service';
import { TransactionType } from '../entities/Transaction';
import { ValidateTransactionOwnershipService } from './validate-transaction-ownership.service';
import { TransactionsService } from './transactions.service';

describe('TransactionsService.createMany', () => {
  it('persists the batch and updates the stored account balance in one transaction', async () => {
    const tx = {
      transaction: {
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: data.name, ...data })),
      },
      bankAccount: {
        findFirst: jest.fn().mockResolvedValue({ balance: 100 }),
        update: jest.fn().mockResolvedValue({}),
      },
    };

    const prismaService = {
      $transaction: jest.fn().mockImplementation((callback) => callback(tx)),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        TransactionsService,
        { provide: TransactionsRepository, useValue: {} },
        { provide: BankAccountsRepository, useValue: {} },
        { provide: CategoriesRepository, useValue: {} },
        { provide: ValidateBankAccountOwnershipService, useValue: { validate: jest.fn() } },
        { provide: ValidateCategoryOwnershipService, useValue: { validate: jest.fn() } },
        { provide: ValidateTransactionOwnershipService, useValue: {} },
        { provide: PrismaService, useValue: prismaService },
      ],
    }).compile();

    const service = moduleRef.get(TransactionsService);

    const created = await service.createMany('user-1', 'account-1', [
      {
        categoryId: 'income-other',
        name: 'Salário',
        value: 50,
        date: '2026-10-05T00:00:00.000Z',
        type: TransactionType.INCOME,
      },
      {
        categoryId: 'expense-other',
        name: 'Mercado',
        value: 20,
        date: '2026-10-07T00:00:00.000Z',
        type: TransactionType.EXPENSE,
      },
    ]);

    expect(created).toHaveLength(2);
    expect(tx.transaction.create).toHaveBeenCalledTimes(2);
    expect(tx.bankAccount.update).toHaveBeenCalledWith({
      where: { id: 'account-1' },
      data: { balance: 130 },
    });
  });
});
