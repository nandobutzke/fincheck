import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { BankType } from '../entities/bank-type';
import { StatementImporter } from './statement-importer';
import { STATEMENT_IMPORTERS } from './statement-importers.token';

@Injectable()
export class StatementImporterRegistry {
  constructor(
    @Inject(STATEMENT_IMPORTERS)
    private readonly importers: StatementImporter[],
  ) {}

  getImporter(bank: BankType): StatementImporter {
    const importer = this.importers.find((item) => item.bank === bank);

    if (!importer) {
      throw new BadRequestException(`Unsupported bank: ${bank}`);
    }

    return importer;
  }
}
