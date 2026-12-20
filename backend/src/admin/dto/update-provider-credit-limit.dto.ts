import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNumber,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateProviderCreditLimitDto {
  @ValidateIf((_object, value) => value !== undefined)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0.01)
  credit_limit_pkr?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  is_locked?: boolean;
}
