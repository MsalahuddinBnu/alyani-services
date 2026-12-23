import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ReportReviewDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
