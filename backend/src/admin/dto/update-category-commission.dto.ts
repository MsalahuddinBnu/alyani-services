import { Type } from 'class-transformer';
import {
  IsNumber,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateCategoryCommissionDto {
  @ValidateIf((_object, value) => value !== undefined)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  commission_rate_pct?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0)
  base_visit_fee_pkr?: number;
}
