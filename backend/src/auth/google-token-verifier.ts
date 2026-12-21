import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

export interface GoogleIdentity {
  email: string;
  fullName: string;
}

@Injectable()
export class GoogleTokenVerifier {
  private readonly client = new OAuth2Client();

  constructor(private readonly configService: ConfigService) {}

  async verify(idToken: string): Promise<GoogleIdentity> {
    const clientId = this.configService.get<string>('GOOGLE_CLIENT_ID');
    if (!clientId) {
      throw new ServiceUnavailableException(
        'Google sign-in is not configured on the backend.',
      );
    }

    const payload = await this.client
      .verifyIdToken({
        idToken,
        audience: clientId,
      })
      .then((ticket) => ticket.getPayload())
      .catch(() => {
        throw new UnauthorizedException(
          'Google sign-in credential is invalid.',
        );
      });

    if (
      !payload?.email ||
      payload.email_verified !== true ||
      !payload.sub
    ) {
      throw new UnauthorizedException(
        'Google sign-in requires a verified email address.',
      );
    }

    return {
      email: payload.email.toLowerCase(),
      fullName:
        payload.name?.trim() || payload.email.split('@')[0] || 'Google user',
    };
  }
}
