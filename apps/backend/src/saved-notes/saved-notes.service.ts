import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, post_status } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const postSelect = {
    post_id: true,
    header: true,
    body: true,
    status: true,
    created_at: true,
    updated_at: true,
    courses: {
        select: {
            course_id: true,
            code: true,
            name: true,
        },
    },
    users: {
        select: {
            id: true,
            name: true,
            username: true,
            avatar_url: true,
        },
    },
    post_files: {
        select: {
            file_id: true,
            file_url: true,
            file_type: true,
        },
    },
    _count: {
        select: {
            comments: true,
            post_votes: {
                where: {
                    value: {
                        gt: 0,
                    },
                },
            },
        },
    },
} satisfies Prisma.postsSelect;

type PostRow = Prisma.postsGetPayload<{
    select: typeof postSelect;
}>;

function toPostResponse(post: PostRow) {
    const {
        courses,
        users,
        post_files,
        _count,
        ...rest
    } = post;

    return {
        ...rest,
        course: courses,
        author: users,
        files: post_files,
        likes: _count.post_votes,
        comments: _count.comments,
    };
}

@Injectable()
export class SavedNotesService {
    constructor(private readonly prisma: PrismaService) {}

    async findAll(userId: string) {
        const savedNotes = await this.prisma.saved_notes.findMany({
            where: {
                user_id: userId,
                posts: {
                    status: post_status.published,
                },
            },
            orderBy: {
                created_at: 'desc',
            },
            select: {
                posts: {
                    select: postSelect,
                },
            },
        });

        return savedNotes.map(({ posts }) =>
            toPostResponse(posts),
        );
    }

    async save(userId: string, postId: string) {
        const post = await this.prisma.posts.findFirst({
            where: {
                post_id: postId,
                status: post_status.published,
            },
            select: {
                post_id: true,
            },
        });

        if (!post) {
            throw new NotFoundException('Post not found.');
        }

        await this.prisma.saved_notes.upsert({
            where: {
                user_id_post_id: {
                    user_id: userId,
                    post_id: postId,
                },
            },
            update: {},
            create: {
                user_id: userId,
                post_id: postId,
            },
        });

        return { message: 'Post saved successfully.' };
    }

    async remove(userId: string, postId: string) {
        await this.prisma.saved_notes.deleteMany({
            where: {
                user_id: userId,
                post_id: postId,
            },
        });

        return { message: 'Post removed from saved notes.' };
    }
}
