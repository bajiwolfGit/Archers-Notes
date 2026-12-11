import type { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from './notifications.service.js';

const OWNER = '11111111-1111-4111-8111-111111111111';
const ACTOR = '22222222-2222-4222-8222-222222222222';
const POST_ID = '33333333-3333-4333-8333-333333333333';

describe('NotificationsService', () => {
  const prisma = {
    notifications: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    posts: { findUnique: vi.fn() },
    comments: { findUnique: vi.fn() },
    users: { findUnique: vi.fn() },
  };
  const service = new NotificationsService(prisma as unknown as PrismaService);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.posts.findUnique.mockResolvedValue({ user_id: OWNER });
    prisma.users.findUnique.mockResolvedValue({
      in_app_notifications: true,
      comment_notifications: true,
    });
  });

  it('notifies the post author of a like', async () => {
    await service.postLiked(POST_ID, ACTOR);

    expect(prisma.notifications.create).toHaveBeenCalledWith({
      data: {
        recipient_id: OWNER,
        actor_id: ACTOR,
        type: 'upvote',
        post_id: POST_ID,
      },
    });
  });

  it('skips your own actions and repeated likes', async () => {
    await service.postLiked(POST_ID, OWNER);
    prisma.notifications.findFirst.mockResolvedValue({ notification_id: 'x' });
    await service.postLiked(POST_ID, ACTOR);

    expect(prisma.notifications.create).not.toHaveBeenCalled();
  });

  it('respects the comment notification preference', async () => {
    prisma.users.findUnique.mockResolvedValue({
      in_app_notifications: true,
      comment_notifications: false,
    });

    await service.commentCreated(POST_ID, 'c1', ACTOR);

    expect(prisma.notifications.create).not.toHaveBeenCalled();
  });

  it('sends one reply notification when the post author is replied to', async () => {
    prisma.comments.findUnique.mockResolvedValue({ user_id: OWNER });

    await service.commentCreated(POST_ID, 'c2', ACTOR, 'c1');

    expect(prisma.notifications.create).toHaveBeenCalledTimes(1);
    expect(prisma.notifications.create.mock.calls[0][0].data.type).toBe(
      'reply',
    );
  });

  it('hides the author of an anonymous comment', async () => {
    prisma.notifications.findMany.mockResolvedValue([
      {
        notification_id: 'n1',
        type: 'comment',
        actor: { id: ACTOR },
        post: { header: 'Notes' },
        comment: { is_anonymous: true },
      },
    ]);

    const { items, next_cursor } = await service.list(OWNER);

    expect(items[0].actor).toBeNull();
    expect(next_cursor).toBeNull();
  });

  it("cannot mark another user's notification as read", async () => {
    prisma.notifications.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.markRead('n1', ACTOR)).rejects.toThrow(
      'Notification not found',
    );
  });
});
