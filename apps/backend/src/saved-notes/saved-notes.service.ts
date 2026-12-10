import { Injectable, NotFoundException } from '@nestjs/common';
import { post_status } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { postSelectFor, toPostResponse } from '../posts/post-response.js';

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
                    select: postSelectFor(userId),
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
