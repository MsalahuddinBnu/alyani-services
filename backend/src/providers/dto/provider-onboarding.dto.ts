import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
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
  @IsOptional()
  @IsInt()
  @Min(1)
  category_id?: number;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  category_ids?: number[];

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  city!: string;

  @IsString()
  @Matches(/^\d{13}$/)
  cnic_number!: string;
}
