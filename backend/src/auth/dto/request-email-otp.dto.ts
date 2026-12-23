import { IsEmail, MaxLength } from 'class-validator';

export class RequestEmailOtpDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;
}
