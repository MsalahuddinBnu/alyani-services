import { IsUUID } from 'class-validator';

export class RequestProviderDto {
  @IsUUID()
  provider_id!: string;
}
