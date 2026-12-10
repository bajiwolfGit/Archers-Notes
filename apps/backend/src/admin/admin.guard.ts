import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';
import { user_role } from '../generated/prisma/client.js';
import { auth } from '../auth.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** The admin making the request, attached to the request by AdminGuard. */
export interface AdminActor {
  id: string;
  name: string;
}

export type AdminRequest = Request & { admin: AdminActor };

/**
 * Lets the request through only when the signed-in user is an admin.
 *
 * The role is read from the database rather than the session cookie cache,
 * so demoting an admin takes effect on their next request.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AdminRequest>();

    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });

    if (!session) {
      throw new UnauthorizedException();
    }

    const user = await this.prisma.users.findUnique({
      where: { id: session.user.id },
      select: { id: true, name: true, role: true },
    });

    if (!user || user.role !== user_role.admin) {
      throw new ForbiddenException('Admins only.');
    }

    request.admin = { id: user.id, name: user.name };

    return true;
  }
}
