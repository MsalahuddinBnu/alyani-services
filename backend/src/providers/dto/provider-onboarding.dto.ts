import { Type } from 'class-transformer';
import {
  IsInt,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ProviderOnboardingDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  full_name!: string;

  @IsString()
  @Matches(/^\+?[1-9]\d{6,14}$/)
  phone!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  category_id!: number;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  city!: string;

  @IsString()
  @Matches(/^\d{13}$/)
  cnic_number!: string;
}
