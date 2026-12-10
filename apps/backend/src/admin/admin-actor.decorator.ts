import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AdminActor, AdminRequest } from './admin.guard.js';

/** The admin attached to the request by AdminGuard. */
export const Admin = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AdminActor =>
    context.switchToHttp().getRequest<AdminRequest>().admin,
);
