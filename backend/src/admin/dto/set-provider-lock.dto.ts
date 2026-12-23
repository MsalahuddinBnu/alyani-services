import { IsBoolean } from 'class-validator';

export class SetProviderLockDto {
  @IsBoolean()
  is_locked!: boolean;
}
