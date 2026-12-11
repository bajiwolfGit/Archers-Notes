/**
 * File: components/posts/comment-item.tsx
 *
 * Description:
 * Provides a reusable component for displaying individual
 * comments in the Archer's Notes application.
 *
 * Displays comment author information, HTML-formatted content,
 * attachments, engagement statistics, and interaction controls.
 *
 * Features:
 * - Displays the comment author's profile information.
 * - Supports navigation to the author's profile page.
 * - Renders sanitized HTML comment content, with its images.
 * - Lists attached documents with a Download link.
 * - Allows users to like and unlike comments (saved right away).
 * - Displays the number of replies.
 * - Supports sharing individual comments.
 * - Provides a dropdown menu to edit, delete or report the comment.
 * - Edits the comment in place with the comment editor.
 * - Shows "(edited)" on edited comments and a placeholder for
 *   deleted comments that still have replies.
 * - Displays replies through CommentReplies.
 * - Supports opening image previews from comment content.
 */

"use client";

// React state and the mouse event type used for image clicks.
import { useState, type MouseEvent } from "react";

// Next.js component for optimized image rendering.
import Image from "next/image";

// Next.js component for client-side navigation.
import Link from "next/link";

// Library for sanitizing HTML content before rendering.
import DOMPurify from "isomorphic-dompurify";

// Component responsible for displaying and managing comment replies.
import CommentReplies from "@/components/posts/comment-replies";

// Rich-text editor, used when editing the comment.
import RichTextEditor from "@/components/ui/rich-text-editor";

// Downloadable file type, shared with posts.
import type { PostAttachment } from "@/components/home/post-card";

// Saves likes for the heart button.
import { saveCommentLike } from "@/lib/comments-api";
import { useLike } from "@/lib/use-like";

/**
 * Comment Interface
 *
 * Defines the structure of a comment object.
 *
 * @property id - Unique identifier of the comment.
 * @property authorId - Author's user id; null when the comment is
 *                      deleted or anonymous.
 * @property name - Display name of the author.
 * @property avatarUrl - Display the profile picture of hte author.
 * @property course - Shown under the author's name (the post's course).
 * @property body - The comment's HTML as saved, without its images.
 * @property text - HTML that is displayed: body plus stored images.
 * @property images - Stored images, with their file ids.
 * @property attachments - Attached documents (PDF, Word, ...).
 * @property time - Relative time when the comment was posted.
 * @property likes - Number of likes received by the comment.
 * @property likedByMe - Whether the current user has liked it.
 * @property isMine - Whether the current user wrote it.
 * @property edited - Whether it was edited after posting.
 * @property deleted - Whether it was deleted (kept for its replies).
 * @property replies - Replies to the comment.
 */
export interface Comment {
    id: string;
    authorId: string | null;
    name: string;
    avatarUrl: string | null;
    course: string;
    body: string;
    text: string;
    images: { id: string; url: string }[];
    attachments: PostAttachment[];
    time: string;
    likes: number;
    likedByMe: boolean;
    isMine: boolean;
    edited: boolean;
    deleted: boolean;
    replies: Comment[];
}

/**
 * CommentItemProps Interface
 *
 * Comment Data:
 * @property comment - Comment object displayed by the component.
 * @property isAdmin - Whether the viewer is an admin (may delete any comment).
 *
 * Interaction States:
 * @property isCollapsed - Whether the comment's replies are hidden.
 * @property isReplying - Whether the reply input is visible.
 * @property replyText - Current text entered into the reply input.
 * @property isMenuOpen - Whether the comment's options menu is open.
 *
 * Callback Functions:
 * @property onToggleReply - Opens or closes the reply input.
 * @property onToggleCollapse - Expands or collapses replies.
 * @property onReplyTextChange - Updates the reply input text.
 * @property onSubmitReply - Submits a reply to the comment.
 * @property onShare - Initiates sharing for the comment.
 * @property onToggleMenu - Opens or closes the comment options menu.
 * @property onReport - Initiates the reporting process.
 * @property onEdit - Saves an edit; resolves to true when it was saved.
 * @property onDelete - Deletes the comment.
 * @property onEditReply - Saves an edited reply; resolves to true when saved.
 * @property onDeleteReply - Deletes a reply.
 * @property onImageClick - Handles clicks on images within the comment.
 */
interface CommentItemProps {
    comment: Comment;
    isAdmin: boolean;
    isCollapsed: boolean;
    isReplying: boolean;
    replyText: string;
    isMenuOpen: boolean;

    onToggleReply: (commentId: string) => void;
    onToggleCollapse: (commentId: string) => void;
    onReplyTextChange: (text: string) => void;
    onSubmitReply: (commentId: string) => void;
    onShare: (commentId: string) => void;
    onToggleMenu: (commentId: string) => void;
    onReport: () => void;
    onEdit: (
        comment: Comment,
        html: string,
        newFiles: File[],
        keptAttachmentIds: string[]
    ) => Promise<boolean>;
    onDelete: (comment: Comment) => void;
    onEditReply: (reply: Comment, text: string) => Promise<boolean>;
    onDeleteReply: (reply: Comment) => void;
    onImageClick: (event: MouseEvent<HTMLDivElement>) => void;
}

/**
 * CommentItem Component
 *
 * Displays an individual comment and its interaction controls.
 * Saving is left to the parent through the callback functions,
 * except likes, which are saved here by useLike.
 *
 * @returns The rendered comment and its interaction controls.
 */
export default function CommentItem({
    comment,
    isAdmin,
    isCollapsed,
    isReplying,
    replyText,
    isMenuOpen,
    onToggleReply,
    onToggleCollapse,
    onReplyTextChange,
    onSubmitReply,
    onShare,
    onToggleMenu,
    onReport,
    onEdit,
    onDelete,
    onEditReply,
    onDeleteReply,
    onImageClick,
}: CommentItemProps) {

    // Like state for the heart button, saved as soon as it is clicked.
    const { liked, likes, toggleLike } = useLike(comment, saveCommentLike);

    // Whether the comment is being edited, and which attached documents
    // are kept (the rest are removed when the edit is saved).
    const [isEditing, setIsEditing] = useState(false);
    const [keptAttachments, setKeptAttachments] = useState(
        comment.attachments
    );

    const canEdit = comment.isMine;
    const canDelete = comment.isMine || isAdmin;
    const canReport = !comment.isMine;

    /**
     * Profile Navigation
     *
     * Your own comments link to your profile page; anyone else's to
     * theirs. Deleted and anonymous comments have no author to link to.
     */
    const profileHref =
        comment.authorId === null
            ? null
            : comment.isMine
              ? "/profile"
              : `/profile/${comment.authorId}`;

    function startEditing() {
        setKeptAttachments(comment.attachments);
        setIsEditing(true);
    }

    return (

        /*
         * Comment Container:
         * The ID allows the comment to be targeted
         * directly through a URL fragment.
         */
        <div
            id={`comment-${comment.id}`}
            className="scroll-mt-24"
        >
            <div className="flex items-start gap-3">

                {/* Profile Picture */}
                {profileHref ? (
                    <Link
                        href={profileHref}
                        aria-label={`View ${comment.name}'s profile`}
                        className="shrink-0"
                    >
                        <Image
                            src={comment.avatarUrl || "/assets/icons/profile.svg"}
                            alt=""
                            width={32}
                            height={32}
                            className="h-8 w-8 rounded-full object-cover"
                        />
                    </Link>
                ) : (
                    <Image
                        src={comment.avatarUrl || "/assets/icons/profile.svg"}
                        alt=""
                        width={32}
                        height={32}
                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                    />
                )}

                <div className="min-w-0 flex-1">

                    {/* Comment Header: author's name, course and time. */}
                    <div className="flex items-center gap-4">
                        <div>
                            {profileHref ? (
                                <Link
                                    href={profileHref}
                                    className="text-xs font-semibold hover:underline"
                                >
                                    {comment.name}
                                </Link>
                            ) : (
                                <span className="text-xs font-semibold">
                                    {comment.name}
                                </span>
                            )}

                            {!comment.deleted && (
                                <p className="text-[10px] text-gray-600">
                                    {comment.course}
                                </p>
                            )}
                        </div>

                        <span className="text-[10px] text-gray-500">
                            {comment.time}
                            {comment.edited && " (edited)"}
                        </span>
                    </div>

                    {comment.deleted ? (

                        /* Deleted comments keep their place for their replies. */
                        <p className="mt-3 text-[11px] italic text-gray-400">
                            This comment was deleted.
                        </p>

                    ) : isEditing ? (

                        /*
                         * Edit Mode:
                         * The comment's documents, which can be removed,
                         * and the editor with its text and images.
                         */
                        <div>
                            {keptAttachments.length > 0 && (
                                <ul
                                    className="mt-3 space-y-2"
                                    aria-label="Existing files"
                                >
                                    {keptAttachments.map((file) => (
                                        <li
                                            key={file.id}
                                            className="flex items-center justify-between rounded border border-gray-200 bg-gray-50 px-3 py-2"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate text-xs font-medium">
                                                    {file.name}
                                                </p>
                                                <p className="text-[10px] text-gray-500">
                                                    {file.label}
                                                </p>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setKeptAttachments(
                                                        (previous) =>
                                                            previous.filter(
                                                                (item) =>
                                                                    item.id !== file.id
                                                            )
                                                    )
                                                }
                                                className="ml-3 text-xs text-red-500 hover:underline"
                                            >
                                                Remove
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}

                            <RichTextEditor
                                variant="comment"
                                placeholder="Edit your comment"
                                content={comment.text}
                                submitLabel="Save"
                                onCancel={() => setIsEditing(false)}
                                onSubmit={async (html, attachments) => {
                                    const saved = await onEdit(
                                        comment,
                                        html,
                                        attachments.map((item) => item.file),
                                        keptAttachments.map((item) => item.id)
                                    );

                                    if (saved) setIsEditing(false);

                                    // Keep the editor's text when saving failed
                                    return saved;
                                }}
                            />
                        </div>

                    ) : (
                        <>
                            {/*
                             * Comment Content:
                             * DOMPurify sanitizes the HTML before it is
                             * rendered. Clicking an image opens the preview.
                             */}
                            <div
                                onClick={onImageClick}
                                className="comment-content mt-3 break-words text-[11px] leading-relaxed [&_pre]:whitespace-pre-wrap [&_pre]:break-words [&_p]:whitespace-pre-wrap [&_strong]:font-bold [&_em]:italic [&_img]:cursor-zoom-in"
                                dangerouslySetInnerHTML={{
                                    __html: DOMPurify.sanitize(comment.text),
                                }}
                            />

                            {/* Attached documents, each with a Download link. */}
                            {comment.attachments.length > 0 && (
                                <ul
                                    className="mt-2 space-y-2"
                                    aria-label="Attached files"
                                >
                                    {comment.attachments.map((file) => (
                                        <li
                                            key={file.id}
                                            className="flex items-center justify-between rounded border border-gray-200 bg-gray-50 px-3 py-2"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate text-xs font-medium">
                                                    {file.name}
                                                </p>
                                                <p className="text-[10px] text-gray-500">
                                                    {file.label}
                                                </p>
                                            </div>

                                            <a
                                                href={file.downloadUrl}
                                                download={file.name}
                                                className="ml-3 shrink-0 text-xs font-semibold text-[#00A651] hover:underline"
                                                aria-label={`Download ${file.name}`}
                                            >
                                                Download
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            )}

                            {/* Comment Actions */}
                            <div className="mt-4 flex items-center gap-7">

                                {/* Like Button */}
                                <button
                                    type="button"
                                    onClick={toggleLike}
                                    aria-pressed={liked}
                                    className="flex items-center gap-2"
                                >
                                    <Image
                                        src={
                                            liked
                                                ? "/assets/icons/like-active.svg"
                                                : "/assets/icons/like.svg"
                                        }
                                        alt=""
                                        width={25}
                                        height={23}
                                    />

                                    <span className="text-xs">{likes}</span>
                                </button>

                                {/* Reply Count Button */}
                                <button
                                    type="button"
                                    onClick={() => onToggleReply(comment.id)}
                                    className="flex items-center gap-2"
                                >
                                    <Image
                                        src="/assets/icons/comment.svg"
                                        alt=""
                                        width={23}
                                        height={23}
                                    />

                                    <span className="text-xs">
                                        {comment.replies.length}
                                    </span>
                                </button>

                                {/* Share Button */}
                                <button
                                    type="button"
                                    onClick={() => onShare(comment.id)}
                                    aria-label="Share comment"
                                    title="Share comment"
                                    className="cursor-pointer"
                                >
                                    <Image
                                        src="/assets/icons/share.svg"
                                        alt=""
                                        width={23}
                                        height={23}
                                    />
                                </button>

                                {/*
                                 * More Options:
                                 * The data-comment-menu attribute lets the
                                 * parent detect clicks outside the menu.
                                 */}
                                {(canEdit || canDelete || canReport) && (
                                    <div
                                        className="relative"
                                        data-comment-menu
                                    >
                                        <button
                                            type="button"
                                            onClick={() => onToggleMenu(comment.id)}
                                            aria-label="More comment options"
                                            aria-expanded={isMenuOpen}
                                        >
                                            <Image
                                                src="/assets/icons/more.svg"
                                                alt=""
                                                width={23}
                                                height={6}
                                            />
                                        </button>

                                        {isMenuOpen && (
                                            <div className="absolute right-0 top-full z-30 mt-2 w-[120px] rounded-md border border-gray-200 bg-white py-1 shadow-md">
                                                {canEdit && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            onToggleMenu(comment.id);
                                                            startEditing();
                                                        }}
                                                        className="w-full px-4 py-2 text-left text-xs text-gray-700 hover:bg-gray-50"
                                                    >
                                                        Edit
                                                    </button>
                                                )}

                                                {canDelete && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            onToggleMenu(comment.id);
                                                            onDelete(comment);
                                                        }}
                                                        className="w-full px-4 py-2 text-left text-xs text-red-500 hover:bg-gray-50"
                                                    >
                                                        Delete
                                                    </button>
                                                )}

                                                {canReport && (
                                                    <button
                                                        type="button"
                                                        onClick={onReport}
                                                        className="w-full px-4 py-2 text-left text-xs text-gray-700 hover:bg-gray-50"
                                                    >
                                                        Report
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </>
                    )}

                    {/* Comment Replies */}
                    <CommentReplies
                        commentId={comment.id}
                        replies={comment.replies}
                        canReply={!comment.deleted}
                        isAdmin={isAdmin}
                        isCollapsed={isCollapsed}
                        isReplying={isReplying}
                        replyText={replyText}
                        onToggleCollapse={onToggleCollapse}
                        onToggleReply={onToggleReply}
                        onReplyTextChange={onReplyTextChange}
                        onSubmitReply={onSubmitReply}
                        onEditReply={onEditReply}
                        onDeleteReply={onDeleteReply}
                    />
                </div>
            </div>
        </div>
    );
}
