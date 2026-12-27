import { Module } from '@nestjs/common';
import { BankAccountsModule } from '../bank-accounts/bank-accounts.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { NubankStatementImporter } from './importers/nubank-statement.importer';
import { StatementImporter } from './importers/statement-importer';
import { StatementImporterRegistry } from './importers/statement-importer.registry';
import { STATEMENT_IMPORTERS } from './importers/statement-importers.token';
import { ImportStatementService } from './services/import-statement.service';
import { StatementImportsController } from './statement-imports.controller';

@Module({
  imports: [BankAccountsModule, TransactionsModule],
  controllers: [StatementImportsController],
  providers: [
    NubankStatementImporter,
    {
      provide: STATEMENT_IMPORTERS,
      useFactory: (...importers: StatementImporter[]) => importers,
      inject: [NubankStatementImporter],
    },
    StatementImporterRegistry,
    ImportStatementService,
  ],
})
export class StatementImportsModule {}
