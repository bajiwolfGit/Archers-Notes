/**
 * File: components/posts/post-comments.tsx
 *
 * Description:
 * Manages the comments section of a post in the Archer's Notes
 * application.
 *
 * Loads the post's comments from the backend and lets users
 * comment, reply, edit and delete their own comments, like
 * comments, collapse replies, share comments, report comments,
 * and preview attached images.
 *
 * Features:
 * - Displays the post's comments and their replies.
 * - Allows users to submit new comments with images and files.
 * - Supports replying to existing comments.
 * - Supports editing and deleting your own comments and replies
 *   (admins may delete any comment).
 * - Allows users to expand or collapse comment replies.
 * - Manages individual comment action menus.
 * - Closes comment menus when clicking outside.
 * - Supports sharing and reporting comments.
 * - Displays attached images in an image preview.
 * - Tells the parent component how many comments there are.
 */

"use client";

// React hooks for managing component state and side effects.
import { useCallback, useEffect, useState } from "react";

// React mouse event type for handling image clicks.
import type { MouseEvent as ReactMouseEvent } from "react";

// Component responsible for displaying an individual comment,
// and the Comment type used to represent comment data.
import CommentItem, {
    type Comment,
} from "@/components/posts/comment-item";

// Component responsible for creating new comments,
// and the attachment type used by the comment editor.
import CommentEditor, {
    type CommentAttachment,
} from "@/components/posts/comment-editor";

// Reusable component for previewing images.
import ImagePreview from "@/components/ui/image-preview";

// Backend calls for comments.
import {
    createComment,
    deleteComment,
    fetchComments,
    toComment,
    updateComment,
    type ApiComment,
} from "@/lib/comments-api";

// Takes new images out of the editor's HTML so they can be uploaded.
import { dataUrlToFile, splitImages } from "@/lib/editor-images";

/**
 * PostCommentsProps Interface
 *
 * @property postId - ID of the post whose comments are shown.
 * @property course - Course code shown under each commenter's name.
 * @property mode - "admin" hides the comment editor and lets the
 *                  viewer delete any comment.
 * @property onShare - Callback function for sharing a comment.
 *                     Receives the ID of the selected comment.
 * @property onReport - Callback function for opening the
 *                      report interface.
 * @property onCommentCountChange - Receives the number of comments
 *                                  (replies included) once they load
 *                                  and whenever it changes.
 * @property onOpenCommentMenu - Optional callback executed when
 *                               a comment menu is toggled.
 */
interface PostCommentsProps {
    postId: string;
    course: string;
    mode?: "user" | "admin";
    onShare: (commentId: string) => void;
    onReport: () => void;
    onCommentCountChange: (count: number) => void;
    onOpenCommentMenu?: () => void;
}

/** Number of comments shown, replies included, deleted ones left out. */
function countComments(comments: Comment[]): number {
    return comments.reduce(
        (total, comment) =>
            total + (comment.deleted ? 0 : 1) + comment.replies.length,
        0
    );
}

/** Escapes a plain-text reply and wraps it in a paragraph. */
function replyHtml(text: string): string {
    return `<p>${text
        .trim()
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")}</p>`;
}

/**
 * PostComments Component
 *
 * Displays and manages the comments section of a post.
 *
 * Delegates individual comment rendering to CommentItem
 * and comment creation to CommentEditor. After each change
 * the comments are loaded again, so what is shown is always
 * what was saved.
 *
 * @returns The interactive comments section of a post.
 */
export default function PostComments({
    postId,
    course,
    mode = "user",
    onShare,
    onReport,
    onCommentCountChange,
    onOpenCommentMenu,
}: PostCommentsProps) {

    const isAdmin = mode === "admin";

    // The post's comments, as last loaded from the backend.
    const [comments, setComments] = useState<Comment[]>([]);

    // Set when the comments could not be loaded.
    const [loadError, setLoadError] = useState<string | null>(null);

    // The comment whose reply input is open, and the text typed into it.
    const [replyingTo, setReplyingTo] = useState<string | null>(null);
    const [replyText, setReplyText] = useState("");

    // Comments whose replies are collapsed.
    const [collapsedReplies, setCollapsedReplies] = useState<Set<string>>(
        () => new Set()
    );

    // The comment whose action menu is open, if any.
    const [openCommentMenu, setOpenCommentMenu] = useState<string | null>(
        null
    );

    // Images shown in the preview, and which one opens first.
    const [commentImagePreview, setCommentImagePreview] = useState<{
        images: string[];
        initialIndex: number;
    } | null>(null);

    /**
     * showComments
     *
     * Shows freshly loaded comments and reports how many there are.
     */
    const showComments = useCallback(
        (apiComments: ApiComment[]) => {
            const loaded = apiComments.map((comment) =>
                toComment(comment, course)
            );

            setComments(loaded);
            setLoadError(null);
            onCommentCountChange(countComments(loaded));
        },
        [course, onCommentCountChange]
    );

    /** Loads the comments again after a change. */
    async function loadComments() {
        try {
            showComments(await fetchComments(postId));
        } catch (error) {
            console.error("Failed to load comments:", error);
            setLoadError("Comments could not be loaded.");
        }
    }

    /**
     * Initial Load Effect
     *
     * Loads the comments, then scrolls to a shared comment
     * (#comment-<id> in the URL) once it is on the page.
     */
    useEffect(() => {
        let isCurrent = true;

        fetchComments(postId)
            .then((apiComments) => {
                if (!isCurrent) return;

                showComments(apiComments);

                const hash = window.location.hash;

                if (hash.startsWith("#comment-")) {
                    // Wait for the comments to be drawn first
                    requestAnimationFrame(() =>
                        document
                            .getElementById(hash.slice(1))
                            ?.scrollIntoView({ behavior: "smooth" })
                    );
                }
            })
            .catch((error) => {
                if (!isCurrent) return;

                console.error("Failed to load comments:", error);
                setLoadError("Comments could not be loaded.");
            });

        return () => {
            isCurrent = false;
        };
    }, [postId, showComments]);

    /**
     * Click Outside Effect
     *
     * Registers a document-level mouse event listener
     * to detect clicks outside comment action menus.
     *
     * If the clicked element is not inside an element
     * containing the data-comment-menu attribute,
     * the currently open comment menu is closed.
     *
     * The event listener is removed when the
     * component unmounts.
     */
    useEffect(() => {

        /**
         * handleClickOutside
         *
         * Determines whether a mouse click occurred
         * outside a comment action menu.
         *
         * @param event - Native mouse event.
         * @returns void
         */
        function handleClickOutside(event: MouseEvent) {
            const target = event.target;

            // Ignore events whose targets are not HTML elements.
            if (!(target instanceof HTMLElement)) return;

            // Close the menu when clicking outside its container.
            if (!target.closest("[data-comment-menu]")) {
                setOpenCommentMenu(null);
            }
        }

        // Listen for mouse clicks anywhere in the document.
        document.addEventListener("mousedown", handleClickOutside);

        // Remove the event listener when the component unmounts.
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    /**
     * handleComment
     *
     * Saves a new top-level comment. Images in the editor's HTML
     * and attached documents are uploaded as files.
     *
     * @returns true when it was saved, so the editor can be cleared.
     */
    async function handleComment(
        html: string,
        attachments: CommentAttachment[]
    ): Promise<boolean> {
        const { body, images } = splitImages(html, []);

        try {
            await createComment(postId, {
                body,
                files: [
                    ...images.map(dataUrlToFile),
                    ...attachments.map((attachment) => attachment.file),
                ],
            });
        } catch (error) {
            alert(error instanceof Error ? error.message : "Could not post your comment.");
            return false;
        }

        await loadComments();
        return true;
    }

    /**
     * handleReply
     *
     * Saves a plain-text reply to a top-level comment.
     * The text is escaped so it is never read as HTML.
     */
    async function handleReply(commentId: string, text: string) {
        if (!text.trim()) return;

        try {
            await createComment(postId, {
                body: replyHtml(text),
                parent_id: commentId,
            });
        } catch (error) {
            alert(error instanceof Error ? error.message : "Could not post your reply.");
            return;
        }

        setReplyText("");
        setReplyingTo(null);
        await loadComments();
    }

    /**
     * handleEdit
     *
     * Saves an edited comment. New images and documents are uploaded;
     * stored images taken out in the editor, and documents removed from
     * the list, are removed from the comment.
     *
     * @returns true when it was saved.
     */
    async function handleEdit(
        comment: Comment,
        html: string,
        newFiles: File[],
        keptAttachmentIds: string[]
    ): Promise<boolean> {
        const storedUrls = comment.images.map((image) => image.url);
        const { body, images } = splitImages(html, storedUrls);

        try {
            await updateComment(comment.id, {
                body,
                files: [
                    ...images
                        .filter((image) => image.startsWith("data:"))
                        .map(dataUrlToFile),
                    ...newFiles,
                ],
                remove_file_ids: [
                    ...comment.images
                        .filter((image) => !images.includes(image.url))
                        .map((image) => image.id),
                    ...comment.attachments
                        .filter((file) => !keptAttachmentIds.includes(file.id))
                        .map((file) => file.id),
                ],
            });
        } catch (error) {
            alert(error instanceof Error ? error.message : "Could not save your comment.");
            return false;
        }

        await loadComments();
        return true;
    }

    /** Saves an edited plain-text reply. */
    async function handleEditReply(reply: Comment, text: string) {
        try {
            await updateComment(reply.id, { body: replyHtml(text) });
        } catch (error) {
            alert(error instanceof Error ? error.message : "Could not save your reply.");
            return false;
        }

        await loadComments();
        return true;
    }

    /** Deletes a comment or reply after the user confirms. */
    async function handleDelete(comment: Comment) {
        if (!window.confirm("Delete this comment? This cannot be undone.")) {
            return;
        }

        try {
            await deleteComment(comment.id);
        } catch (error) {
            alert(error instanceof Error ? error.message : "Could not delete the comment.");
            return;
        }

        await loadComments();
    }

    /**
     * toggleReplies
     *
     * Expands or collapses the replies associated
     * with a specific comment.
     *
     * If the comment ID is already in the
     * collapsedReplies Set, it is removed.
     *
     * Otherwise, the comment ID is added.
     *
     * @param commentId - ID of the comment whose replies are toggled.
     * @returns void
     */
    function toggleReplies(commentId: string) {
        setCollapsedReplies((previous) => {

            // Create a new Set to preserve state immutability.
            const updated = new Set(previous);

            // Toggle the comment's collapsed state.
            if (updated.has(commentId)) {
                updated.delete(commentId);
            } else {
                updated.add(commentId);
            }

            return updated;
        });
    }

    /**
     * handleCommentImageClick
     *
     * Handles clicks on images inside a comment.
     *
     * Checks whether the clicked element is an image.
     * If so, retrieves all images inside the clicked
     * comment's image container.
     *
     * Determines which image was clicked and opens
     * the image preview at the corresponding index.
     *
     * @param event - React mouse event from the image container.
     * @returns void
     */
    function handleCommentImageClick(
        event: ReactMouseEvent<HTMLDivElement>
    ) {
        const target = event.target;

        // Ignore clicks that are not directly on an image.
        if (!(target instanceof HTMLImageElement)) return;

        // Retrieve all images within the clicked container.
        const images = Array.from(
            event.currentTarget.querySelectorAll("img")
        );

        // Determine the index of the clicked image.
        const initialIndex = images.indexOf(target);

        // Ignore the event if the clicked image is not found.
        if (initialIndex === -1) return;

        // Open the image preview with the selected image.
        setCommentImagePreview({
            images: images.map((image) => image.src),
            initialIndex,
        });
    }

    return (
        <>
            {/*
             * Comment Editor:
             * Displays the interface for creating new comments.
             *
             * When a comment is submitted, CommentEditor
             * passes its HTML content and attachments
             * to handleComment.
             */}
            {!isAdmin && (
                <CommentEditor onSubmit={handleComment} />
            )}

            {/* Shown when the comments could not be loaded. */}
            {loadError && (
                <p className="mt-6 text-xs text-gray-500">{loadError}</p>
            )}

            {/*
             * Comments List:
             * Displays all top-level comments.
             *
             * Each comment is rendered through CommentItem,
             * which receives the comment's data, current
             * interaction states, and event handlers.
             */}
            <div className={isAdmin ? "mt-4 space-y-7" : "mt-7 space-y-7"}>
                {comments.map((item) => (
                    <CommentItem
                        key={item.id}

                        // Current comment data.
                        comment={item}

                        // Admins may delete any comment.
                        isAdmin={isAdmin}

                        // Whether this comment's replies are collapsed.
                        isCollapsed={collapsedReplies.has(item.id)}

                        // Whether this comment's reply editor is active.
                        isReplying={replyingTo === item.id}

                        // Current reply input text.
                        replyText={replyText}

                        // Whether this comment's action menu is open.
                        isMenuOpen={openCommentMenu === item.id}

                        // Open or close the reply editor for this comment.
                        onToggleReply={(commentId) => {
                            setReplyingTo((previous) =>
                                previous === commentId ? null : commentId
                            );
                        }}

                        // Expand or collapse this comment's replies.
                        onToggleCollapse={toggleReplies}

                        // Update the current reply text.
                        onReplyTextChange={setReplyText}

                        // Save a reply; the input is reset once it is saved.
                        onSubmitReply={(commentId) => {
                            handleReply(commentId, replyText);
                        }}

                        // Forward comment sharing to the parent component.
                        onShare={onShare}

                        // Toggle the comment's action menu.
                        onToggleMenu={(commentId) => {
                            onOpenCommentMenu?.();

                            setOpenCommentMenu((previous) =>
                                previous === commentId ? null : commentId
                            );
                        }}

                        // Close the menu and open the report interface.
                        onReport={() => {
                            setOpenCommentMenu(null);
                            onReport();
                        }}

                        // Save or delete the comment and its replies.
                        onEdit={handleEdit}
                        onDelete={handleDelete}
                        onEditReply={handleEditReply}
                        onDeleteReply={handleDelete}

                        // Open the image preview when an image is clicked.
                        onImageClick={handleCommentImageClick}
                    />
                ))}
            </div>

            {/*
             * Comment Image Preview:
             * Displays the image preview only when
             * commentImagePreview contains image data.
             *
             * Receives the image URLs and the index
             * of the image initially selected.
             *
             * Closing the preview resets its state to null.
             */}
            {commentImagePreview !== null && (
                <ImagePreview
                    images={commentImagePreview.images}
                    initialIndex={commentImagePreview.initialIndex}
                    alt="Comment attachment"
                    onClose={() => setCommentImagePreview(null)}
                />
            )}
        </>
    );
}