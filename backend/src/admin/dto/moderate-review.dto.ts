import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ModerateReviewDto {
  @IsIn(['active', 'hidden', 'reported'])
  status!: 'active' | 'hidden' | 'reported';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
