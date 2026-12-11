import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  notification_type,
  post_status,
  type Prisma,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ListNotificationsQueryDto } from './dto/list-notifications-query.dto.js';

const DEFAULT_LIMIT = 20;

interface NewNotification {
  recipient_id: string;
  actor_id: string;
  type: notification_type;
  post_id?: string;
  comment_id?: string;
}

const notificationSelect = {
  notification_id: true,
  type: true,
  post_id: true,
  comment_id: true,
  is_read: true,
  created_at: true,
  actor: { select: { id: true, name: true, username: true, avatar_url: true } },
  post: { select: { header: true } },
  comment: { select: { is_anonymous: true } },
} satisfies Prisma.notificationsSelect;

function visibleTo(userId: string): Prisma.notificationsWhereInput {
  return {
    recipient_id: userId,
    AND: [
      { OR: [{ post_id: null }, { post: { status: post_status.published } }] },
      { OR: [{ comment_id: null }, { comment: { deleted_at: null } }] },
    ],
  };
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: ListNotificationsQueryDto = {}) {
    const limit = query.limit ?? DEFAULT_LIMIT;

    const rows = await this.prisma.notifications.findMany({
      where: {
        ...visibleTo(userId),
        ...(query.unread !== undefined && { is_read: !query.unread }),
      },
      orderBy: [{ created_at: 'desc' }, { notification_id: 'desc' }],
      take: limit + 1,
      ...(query.cursor && {
        cursor: { notification_id: query.cursor },
        skip: 1,
      }),
      select: notificationSelect,
    });

    const page = rows.slice(0, limit);

    return {
      items: page.map(({ actor, post, comment, ...row }) => ({
        ...row,
        actor:
          comment?.is_anonymous && row.type !== notification_type.upvote
            ? null
            : actor,
        post_title: post?.header ?? null,
      })),
      next_cursor:
        rows.length > limit ? page[page.length - 1].notification_id : null,
    };
  }

  async unreadCount(userId: string) {
    const count = await this.prisma.notifications.count({
      where: { ...visibleTo(userId), is_read: false },
    });

    return { count };
  }

  async markRead(notificationId: string, userId: string) {
    const { count } = await this.prisma.notifications.updateMany({
      where: { notification_id: notificationId, recipient_id: userId },
      data: { is_read: true },
    });

    if (count === 0) throw new NotFoundException('Notification not found');
  }

  async markAllRead(userId: string) {
    const { count } = await this.prisma.notifications.updateMany({
      where: { recipient_id: userId, is_read: false },
      data: { is_read: true },
    });

    return { updated: count };
  }

  async remove(notificationId: string, userId: string) {
    const { count } = await this.prisma.notifications.deleteMany({
      where: { notification_id: notificationId, recipient_id: userId },
    });

    if (count === 0) throw new NotFoundException('Notification not found');
  }

  async commentCreated(
    postId: string,
    commentId: string,
    actorId: string,
    repliedToId?: string,
  ) {
    await this.safely(async () => {
      const [post, repliedTo] = await Promise.all([
        this.prisma.posts.findUnique({
          where: { post_id: postId },
          select: { user_id: true },
        }),
        repliedToId
          ? this.prisma.comments.findUnique({
              where: { comment_id: repliedToId },
              select: { user_id: true },
            })
          : null,
      ]);

      const base = {
        actor_id: actorId,
        post_id: postId,
        comment_id: commentId,
      };

      if (repliedTo) {
        await this.send({
          ...base,
          recipient_id: repliedTo.user_id,
          type: notification_type.reply,
        });
      }

      if (post && post.user_id !== repliedTo?.user_id) {
        await this.send({
          ...base,
          recipient_id: post.user_id,
          type: notification_type.comment,
        });
      }
    });
  }

  async postLiked(postId: string, actorId: string) {
    await this.safely(async () => {
      const post = await this.prisma.posts.findUnique({
        where: { post_id: postId },
        select: { user_id: true },
      });
      if (!post) return;

      await this.sendOnce({
        recipient_id: post.user_id,
        actor_id: actorId,
        type: notification_type.upvote,
        post_id: postId,
      });
    });
  }

  async commentLiked(commentId: string, actorId: string) {
    await this.safely(async () => {
      const comment = await this.prisma.comments.findUnique({
        where: { comment_id: commentId },
        select: { user_id: true, post_id: true },
      });
      if (!comment) return;

      await this.sendOnce({
        recipient_id: comment.user_id,
        actor_id: actorId,
        type: notification_type.upvote,
        post_id: comment.post_id,
        comment_id: commentId,
      });
    });
  }

  async userFollowed(followingId: string, followerId: string) {
    await this.safely(() =>
      this.sendOnce({
        recipient_id: followingId,
        actor_id: followerId,
        type: notification_type.follow,
      }),
    );
  }

  private async sendOnce(data: NewNotification) {
    const existing = await this.prisma.notifications.findFirst({
      where: {
        ...data,
        post_id: data.post_id ?? null,
        comment_id: data.comment_id ?? null,
      },
      select: { notification_id: true },
    });

    if (!existing) await this.send(data);
  }

  private async send(data: NewNotification) {
    if (data.recipient_id === data.actor_id) return;

    const recipient = await this.prisma.users.findUnique({
      where: { id: data.recipient_id },
      select: { in_app_notifications: true, comment_notifications: true },
    });

    if (!recipient?.in_app_notifications) return;

    const isCommentType =
      data.type === notification_type.comment ||
      data.type === notification_type.reply;
    if (isCommentType && !recipient.comment_notifications) return;

    await this.prisma.notifications.create({ data });
  }

  private async safely(work: () => Promise<void>) {
    try {
      await work();
    } catch (error) {
      this.logger.error(
        'Could not create a notification',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
