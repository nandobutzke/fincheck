import { IsEnum, IsNotEmpty, IsUUID } from 'class-validator';
import { BankType } from '../entities/bank-type';

export class ImportStatementDto {
  @IsUUID()
  @IsNotEmpty()
  bankAccountId: string;

  @IsEnum(BankType)
  @IsNotEmpty()
  bank: BankType;
}
