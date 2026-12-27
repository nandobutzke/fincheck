import {
  Body,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ActiveUserId } from 'src/shared/decorators/ActiveUserId';
import { ImportStatementDto } from './dto/import-statement.dto';
import { StatementFile } from './entities/statement-file';
import { ImportStatementService } from './services/import-statement.service';

@Controller('statement-imports')
export class StatementImportsController {
  constructor(private readonly importStatementService: ImportStatementService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  importStatement(
    @ActiveUserId() userId: string,
    @UploadedFile() file: StatementFile,
    @Body() importStatementDto: ImportStatementDto,
  ) {
    return this.importStatementService.import(userId, importStatementDto, file);
  }
}
