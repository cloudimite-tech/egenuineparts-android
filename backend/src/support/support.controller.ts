import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { NoGuestGuard } from '../common/guards/no-guest.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { CurrentUser, JwtUser } from '../common/decorators/current-user.decorator';
import { SUPPORT_CATEGORIES, SupportCategory, SupportService, SupportStatus } from './support.service';

class CreateTicketDto {
  @IsIn(SUPPORT_CATEGORIES as unknown as string[], { message: 'Choose what your request is about.' }) category: SupportCategory;
  @IsString() @MinLength(3, { message: 'Add a short subject.' }) @MaxLength(150) subject: string;
  @IsString() @MinLength(5, { message: 'Tell us a little more.' }) @MaxLength(4000) message: string;
}
class MessageDto {
  @IsString() @MinLength(1, { message: 'Type a message.' }) @MaxLength(4000) body: string;
}
class AdminReplyDto extends MessageDto {
  @IsOptional() @IsBoolean() close?: boolean;
}
class StatusDto {
  @IsIn(['OPEN', 'ANSWERED', 'CLOSED']) status: SupportStatus;
}
class StatusQuery {
  @IsOptional() @IsIn(['OPEN', 'ANSWERED', 'CLOSED']) status?: SupportStatus;
}

/** The app's "Help & support": a signed-in user's own requests. */
@Controller('support')
@UseGuards(JwtAuthGuard, NoGuestGuard)
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get('tickets')
  list(@CurrentUser() user: JwtUser) {
    return this.support.myTickets(user.sub);
  }

  @Get('unread')
  unread(@CurrentUser() user: JwtUser) {
    return this.support.unreadForUser(user.sub);
  }

  @Post('tickets')
  create(@CurrentUser() user: JwtUser, @Body() dto: CreateTicketDto) {
    return this.support.create(user.sub, dto);
  }

  @Get('tickets/:id')
  get(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.support.thread(id, user.sub);
  }

  @Post('tickets/:id/messages')
  reply(@CurrentUser() user: JwtUser, @Param('id') id: string, @Body() dto: MessageDto) {
    return this.support.userReply(id, user.sub, dto.body);
  }

  @Post('tickets/:id/close')
  @HttpCode(200)
  close(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.support.userClose(id, user.sub);
  }
}

/** Admin panel: answer users' support requests. */
@Controller('admin/support')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  list(@Query() q: StatusQuery) {
    return this.support.adminList(q.status);
  }

  @Get('counts')
  counts() {
    return this.support.adminCounts();
  }

  @Get(':id')
  get(@CurrentUser() admin: JwtUser, @Param('id') id: string) {
    return this.support.adminThread(id, admin.sub);
  }

  @Post(':id/messages')
  reply(@CurrentUser() admin: JwtUser, @Param('id') id: string, @Body() dto: AdminReplyDto) {
    return this.support.adminReply(id, admin.sub, dto.body, !!dto.close);
  }

  @Post(':id/status')
  @HttpCode(200)
  status(@CurrentUser() admin: JwtUser, @Param('id') id: string, @Body() dto: StatusDto) {
    return this.support.adminSetStatus(id, admin.sub, dto.status);
  }
}
