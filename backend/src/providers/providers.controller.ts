import { Body, Controller, Get, Patch, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { NearbyProvidersDto } from './dto/nearby-providers.dto.js';
import { UpdateProviderStatusDto } from './dto/update-provider-status.dto.js';
import { ProvidersService } from './providers.service.js';

@Controller('providers')
export class ProvidersController {
  constructor(private readonly providersService: ProvidersService) {}

  @Patch('status')
  @UseGuards(JwtAuthGuard)
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Body() update: UpdateProviderStatusDto,
  ) {
    return this.providersService.updateStatus(user, update);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMyStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.providersService.getMyStatus(user);
  }

  @Get('nearby')
  findNearby(@Query() query: NearbyProvidersDto) {
    return this.providersService.findNearby(query);
  }
}
