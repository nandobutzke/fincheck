import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BankType } from '../entities/bank-type';
import { NubankStatementImporter } from './nubank-statement.importer';
import { StatementImporter } from './statement-importer';
import { StatementImporterRegistry } from './statement-importer.registry';
import { STATEMENT_IMPORTERS } from './statement-importers.token';

describe('StatementImporterRegistry', () => {
  let registry: StatementImporterRegistry;
  let nubankImporter: NubankStatementImporter;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        NubankStatementImporter,
        {
          provide: STATEMENT_IMPORTERS,
          useFactory: (...importers: StatementImporter[]) => importers,
          inject: [NubankStatementImporter],
        },
        StatementImporterRegistry,
      ],
    }).compile();

    registry = moduleRef.get(StatementImporterRegistry);
    nubankImporter = moduleRef.get(NubankStatementImporter);
  });

  it('resolves the Nubank importer from the DI-registered strategies', () => {
    expect(registry.getImporter(BankType.NUBANK)).toBe(nubankImporter);
  });

  it('rejects an institution without a registered importer', () => {
    expect(() => registry.getImporter(BankType.INTER)).toThrow(BadRequestException);
    expect(() => registry.getImporter(BankType.INTER)).toThrow('Unsupported bank: INTER');
  });
});
