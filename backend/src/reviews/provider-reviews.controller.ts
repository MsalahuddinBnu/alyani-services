import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { ListReviewsQueryDto } from './dto/list-reviews.dto.js';
import { ReviewsService } from './reviews.service.js';

@Controller('provider/reviews')
@UseGuards(JwtAuthGuard)
export class ProviderReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get('summary')
  getSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListReviewsQueryDto,
  ) {
    return this.reviewsService.getProviderSummary(user, query);
  }
}
