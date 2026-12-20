import { IsEnum } from 'class-validator';
import { AllowedBookingStatus } from '../bookings.types.js';

export class UpdateBookingStatusDto {
  @IsEnum(AllowedBookingStatus)
  status!: AllowedBookingStatus;
}
