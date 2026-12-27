import { readFileSync } from 'fs';
import { join } from 'path';
import { TransactionType } from '../../transactions/entities/Transaction';
import { BankType } from '../entities/bank-type';
import { StatementFile } from '../entities/statement-file';
import { NubankStatementImporter } from './nubank-statement.importer';
import { parseNubankPdfItems } from './nubank-pdf.parser';

function statementFile(
  content: string | Buffer,
  originalname = 'nubank.csv',
  mimetype = 'text/csv',
): StatementFile {
  const buffer = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  return {
    buffer,
    originalname,
    mimetype,
    size: buffer.length,
  };
}

const CHECKING_CSV = [
  'Data,Valor,Identificador,Descrição',
  '04/11/2026,-10.00,id-pix,Transferência enviada pelo Pix - Cliente A',
  '06/11/2026,200.00,id-in,Transferência Recebida - Cliente B',
  '11/11/2026,-195.00,id-shared,Transferência enviada pelo Pix',
  '11/11/2026,195.00,id-shared,Estorno - Transferência enviada pelo Pix',
  '28/11/2026,-4523.77,id-bill,Pagamento de fatura',
].join('\n');

describe('NubankStatementImporter', () => {
  const importer = new NubankStatementImporter();

  it('exposes the Nubank bank type', () => {
    expect(importer.bank).toBe(BankType.NUBANK);
  });

  it('converts a Nubank checking-account CSV into the normalized model', async () => {
    const rows = await importer.import(statementFile(CHECKING_CSV));

    expect(rows).toEqual([
      {
        name: 'Transferência enviada pelo Pix - Cliente A',
        value: 10,
        date: new Date(Date.UTC(2026, 10, 4, 12)),
        type: TransactionType.EXPENSE,
        externalId: 'id-pix',
      },
      {
        name: 'Transferência Recebida - Cliente B',
        value: 200,
        date: new Date(Date.UTC(2026, 10, 6, 12)),
        type: TransactionType.INCOME,
        externalId: 'id-in',
      },
      {
        name: 'Transferência enviada pelo Pix',
        value: 195,
        date: new Date(Date.UTC(2026, 10, 11, 12)),
        type: TransactionType.EXPENSE,
        externalId: 'id-shared',
      },
      {
        name: 'Estorno - Transferência enviada pelo Pix',
        value: 195,
        date: new Date(Date.UTC(2026, 10, 11, 12)),
        type: TransactionType.INCOME,
        externalId: 'id-shared',
      },
      {
        name: 'Pagamento de fatura',
        value: 4523.77,
        date: new Date(Date.UTC(2026, 10, 28, 12)),
        type: TransactionType.EXPENSE,
        externalId: 'id-bill',
      },
    ]);
  });

  it('keeps commas inside a quoted description', async () => {
    const file = statementFile(
      [
        'Data,Valor,Identificador,Descrição',
        '10/10/2026,-12.50,abc-1,"Pix enviado, mercado"',
      ].join('\n'),
    );

    const [transaction] = await importer.import(file);

    expect(transaction.name).toBe('Pix enviado, mercado');
    expect(transaction.type).toBe(TransactionType.EXPENSE);
    expect(transaction.value).toBe(12.5);
  });

  it('maps a Nubank checking-account PDF from positioned text items', () => {
    const rows = parseNubankPdfItems([
      { str: 'Movimentações', x: 57, y: 561, page: 1 },
      { str: '04 NOV 2026', x: 58, y: 539, page: 1 },
      { str: 'Total de saídas', x: 120, y: 539, page: 1 },
      { str: '- 10,00', x: 506, y: 539, page: 1 },
      { str: 'Transferência enviada pelo Pix', x: 120, y: 518, page: 1 },
      { str: 'Cliente A', x: 262, y: 518, page: 1 },
      { str: '10,00', x: 511, y: 518, page: 1 },
      { str: '06 NOV 2026', x: 58, y: 473, page: 1 },
      { str: 'Total de entradas', x: 120, y: 473, page: 1 },
      { str: '+ 200,00', x: 497, y: 473, page: 1 },
      { str: 'Transferência Recebida', x: 120, y: 452, page: 1 },
      { str: 'Cliente B - NU', x: 259, y: 452, page: 1 },
      { str: '200,00', x: 505, y: 452, page: 1 },
      { str: 'PAGAMENTOS - IP (0260) Agência: 1 Conta:', x: 259, y: 432, page: 1 },
      { str: '61572287-7', x: 259, y: 412, page: 1 },
      { str: 'Tem alguma dúvida?', x: 57, y: 115, page: 1 },
      { str: 'CPF', x: 363, y: 768, page: 2 },
      { str: 'Agência', x: 442, y: 768, page: 2 },
      { str: 'Conta', x: 509, y: 768, page: 2 },
      { str: '11 NOV 2026', x: 58, y: 547, page: 2 },
      { str: 'Total de saídas', x: 120, y: 547, page: 2 },
      { str: '- 2.514,15', x: 493, y: 547, page: 2 },
      { str: 'Pagamento de boleto efetuado', x: 120, y: 526, page: 2 },
      { str: 'EMPRESA LTDA', x: 262, y: 526, page: 2 },
      { str: '2.514,15', x: 504, y: 526, page: 2 },
      { str: '28 NOV 2026', x: 58, y: 666, page: 3 },
      { str: 'Total de saídas', x: 120, y: 666, page: 3 },
      { str: '- 4.523,77', x: 495, y: 666, page: 3 },
      { str: 'Pagamento de fatura', x: 120, y: 645, page: 3 },
      { str: '4.523,77', x: 501, y: 645, page: 3 },
      { str: 'O saldo líquido corresponde ao total de depósitos.', x: 57, y: 593, page: 3 },
    ]);

    expect(rows).toEqual([
      {
        name: 'Transferência enviada pelo Pix - Cliente A',
        value: 10,
        date: new Date(Date.UTC(2026, 10, 4, 12)),
        type: TransactionType.EXPENSE,
      },
      {
        name: 'Transferência Recebida - Cliente B - NU PAGAMENTOS - IP (0260) Agência: 1 Conta: 61572287-7',
        value: 200,
        date: new Date(Date.UTC(2026, 10, 6, 12)),
        type: TransactionType.INCOME,
      },
      {
        name: 'Pagamento de boleto efetuado - EMPRESA LTDA',
        value: 2514.15,
        date: new Date(Date.UTC(2026, 10, 11, 12)),
        type: TransactionType.EXPENSE,
      },
      {
        name: 'Pagamento de fatura',
        value: 4523.77,
        date: new Date(Date.UTC(2026, 10, 28, 12)),
        type: TransactionType.EXPENSE,
      },
    ]);
  });

  it('rejects an unsupported file type', async () => {
    await expect(importer.import(statementFile('not a csv', 'extrato.ofx'))).rejects.toThrow(
      'Nubank statements must be a CSV or PDF file.',
    );
  });

  it('rejects a CSV with unexpected headers', async () => {
    const file = statementFile('date,title,amount\n2026-10-05,Mercado,10.00');

    await expect(importer.import(file)).rejects.toThrow(
      'Invalid Nubank CSV. Expected columns: Data, Valor, Identificador, Descrição.',
    );
  });

  it('rejects a malformed amount', async () => {
    const file = statementFile(
      ['Data,Valor,Identificador,Descrição', '05/10/2026,abc,id-1,Padaria'].join('\n'),
    );

    await expect(importer.import(file)).rejects.toThrow('Invalid amount on line 2.');
  });

  it('rejects an empty file', async () => {
    await expect(importer.import(statementFile(''))).rejects.toThrow('The statement file is empty.');
  });

  it('rejects a PDF that is not a Nubank checking-account statement', async () => {
    const fixture = readFileSync(join(__dirname, 'nubank-statement.importer.ts'));

    await expect(
      importer.import(statementFile(fixture, 'extrato.pdf', 'application/pdf')),
    ).rejects.toThrow();
  });
});
