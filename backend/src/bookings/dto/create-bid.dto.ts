import { Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateBidDto {
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0.01)
  offered_price_pkr!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  eta_minutes!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
