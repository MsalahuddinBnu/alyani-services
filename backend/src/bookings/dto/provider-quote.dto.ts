import { Type } from 'class-transformer';
import {
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class ProviderQuoteDto {
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0.01)
  quoted_price_pkr!: number;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  work_notes?: string;
}
