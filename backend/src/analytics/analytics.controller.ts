import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { AnalyticsService } from './analytics.service';

class AnalyticsQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(730) days?: number;
  @IsOptional() @IsString() @MaxLength(64) storeId?: string;
}

@Controller('admin/analytics')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  report(@Query() q: AnalyticsQuery) {
    return this.analytics.report(q.days, q.storeId || undefined);
  }
}
