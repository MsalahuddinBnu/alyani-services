import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateProviderCommissionLimitsDto {
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @Transform(({ value }) => (value === null ? null : Number(value)))
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0.01)
  commission_block_limit_pkr?: number | null;

  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @Transform(({ value }) => (value === null ? null : Number(value)))
  @IsInt()
  @Min(1)
  commission_block_limit_picked_count?: number | null;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  is_locked?: boolean;
}
