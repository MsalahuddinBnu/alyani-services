import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateCommissionSettingsDto {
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
  @Transform(({ value }) => (value === null ? null : Number(value)))
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0)
  flat_lead_fee_pkr?: number;
}
