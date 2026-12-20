import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export enum KycDecision {
  Approve = 'approve',
  Reject = 'reject',
}

export class ReviewKycDto {
  @IsEnum(KycDecision)
  decision!: KycDecision;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  admin_notes?: string;
}
