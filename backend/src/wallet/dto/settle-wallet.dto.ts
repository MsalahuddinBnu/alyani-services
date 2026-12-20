import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export enum SettlementMethod {
  JazzCash = 'jazzcash',
  EasyPaisa = 'easypaisa',
}

export class SettleWalletDto {
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0.01)
  amount_pkr!: number;

  @IsEnum(SettlementMethod)
  payment_method!: SettlementMethod;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  payment_reference!: string;
}
