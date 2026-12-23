import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Matches,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class CreateBookingDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  category_id!: number;

  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat?: number | null;

  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  address_text!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MaxLength(1_400_000, { each: true })
  @Matches(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/, {
    each: true,
  })
  photo_urls?: string[];

  @IsOptional()
  @IsObject()
  booking_details?: Record<string, unknown>;

  @IsOptional()
  @IsIn(['direct', 'broadcast'])
  delivery_mode?: 'direct' | 'broadcast';

  @IsOptional()
  @IsUUID()
  target_provider_id?: string;

  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0)
  offered_price_pkr!: number;
}
