/**
 * File: components/posts/post-details.tsx
 *
 * Description:
 * Renders the full details of an Archer's Notes post, including author
 * information, note content, images, engagement controls, and comments.
 *
 * Features:
 * - Links to the post author's profile and supports back navigation.
 * - Provides owner-only pin, edit, and delete controls.
 * - Provides a report menu for posts belonging to other users.
 * - Supports liking, bookmarking, and sharing posts or individual comments.
 * - Displays image grids and a full-screen image preview.
 * - Displays comments and tracks newly added top-level comments.
 * - Opens report and deletion confirmation modals.
 *
 * Note: Interaction states are local to this component unless delegated
 * to the shared posts context or a callback.
 */

"use client";

// React hooks for interaction state, document listeners, and menu references.
import { useState, useEffect, useRef } from "react";

// Next.js router for history navigation and redirects after deletion.
import { useRouter } from "next/navigation";

// Next.js optimized image component.
import Image from "next/image";

// Next.js client-side profile navigation.
import Link from "next/link";

// Shared post actions for deleting a post and opening the edit modal.
import { usePosts } from "@/context/posts-context";

// Child component responsible for displaying and handling post comments.
import PostComments from "@/components/posts/post-comments";

// Dialog for submitting a report about a post or comment.
import ReportModal from "@/components/posts/report-modal";

// Confirmation dialog shown before deleting an owned post.
import DeleteNoteModal from "@/components/posts/delete-note-modal";

// Image viewer for opening an attachment at its selected index.
import ImagePreview from "@/components/ui/image-preview";

// Like state for the heart button, saved to the backend.
import { usePostLike } from "@/lib/use-post-like";

// Shared TypeScript shape for post data.
import type { Post } from "@/components/home/post-card";

// Saved Notes
import { useSavedNotes } from "@/context/saved-notes-context";

// Sanitizes rich-text HTML before rendering it into the post body.
import DOMPurify from "isomorphic-dompurify";

/** Props containing the post to display. */
interface PostDetailsProps {
    post: Post;
    mode?: "user" | "admin";
    adminActions?: React.ReactNode;
}

/**
 * PostDetails
 *
 * Displays one post and coordinates its actions, comments, and dialogs.
 * @param post - The post to render, including author, images, and counts.
 * @returns The post detail view and its associated overlays.
 */
export default function PostDetails({
    post,
    mode = "user",
    adminActions,
}: PostDetailsProps) {
    const isAdmin = mode === "admin";

    // Navigation controller for returning to the previous page or redirecting.
    const router = useRouter();

    // Actions provided by the shared posts context.
    const { deletePost, openEditPost, currentUserId } = usePosts();

    // The logged-in user owns the post when they are its author.
    const isOwner = currentUserId !== null && post.authorId === currentUserId;

    // Route to the current user profile or the post author’s public profile.
    const profileHref = isOwner
        ? "/profile"
        : `/profile/${post.authorId}`;
    
    // Normalize optional image data to an array for grid rendering.
    const images = post.images ?? [];
    const attachments = post.attachments ?? [];
    

    // Post interactions: locally track pinned, liked, and saved states.
    const [isPinned, setIsPinned] = useState(false);
    const { liked, likes, toggleLike } = usePostLike(post);
    const { isSaved, savePost, unsavePost } = useSavedNotes();

    const [isSaving, setIsSaving] = useState(false);

    const saved = isSaved(post.id);

    // Modals and menus: control the options menu and report/delete dialogs.
    const [showMoreMenu, setShowMoreMenu] = useState(false);
    const [showReportModal, setShowReportModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);

    // Comments: the number PostComments reports once they load (replies
    // included). Until then, the count that came with the post is shown.
    const [commentCount, setCommentCount] = useState<number | null>(null);

    // Image preview: null means closed; a number selects the opening image.
    const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(
        null
    );

    // DOM reference used to detect clicks outside the post options menu.
    const moreMenuRef = useRef<HTMLDivElement>(null);

    /**
     * Register a document-level mouse listener to dismiss the post menu
     * when a click occurs outside its referenced container.
     * The cleanup removes the listener when the component unmounts.
     */
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            const target = event.target;

            if (!(target instanceof Node)) return;

            if (
                moreMenuRef.current &&
                !moreMenuRef.current.contains(target)
            ) {
                setShowMoreMenu(false);
            }
        }

        document.addEventListener("mousedown", handleClickOutside);

        // Render the post body, action controls, comments, and modal overlays.
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    /**
     * Share the post or a specific comment.
     * A comment ID adds a URL fragment so recipients can target that comment.
     * Uses native sharing when available and clipboard copying otherwise.
     * Cancellation of the native share sheet is not treated as an error.
     * @param commentId - Optional ID of the comment being shared.
     */
    async function handleShare(commentId?: string) {
        const url = new URL(window.location.href);

        // Include the comment ID when sharing a specific comment
        if (commentId !== undefined) {
            url.hash = `comment-${commentId}`;
        }

        const shareData = {
            title: post.title,
            text:
                commentId !== undefined
                    ? "Check out this comment on Archer's Notes!"
                    : `Check out ${post.title} on Archer's Notes!`,
            url: url.toString(),
        };

        try {
            if (navigator.share) {
                await navigator.share(shareData);
            } else {
                await navigator.clipboard.writeText(shareData.url);
                alert("Link copied to clipboard!");
            }
        } catch (error) {
            // Ignore when the user cancels the share dialog
            if (error instanceof DOMException && error.name === "AbortError") {
                return;
            }

            console.error("Sharing failed:", error);
        }
    }

    /**
     * Delete the current post through context, close the confirmation
     * dialog, and replace the current history entry with the home route.
     */
    function handleDeletePost() {
        deletePost(post.id);
        setShowDeleteModal(false);
        router.replace("/");
    }

    return (
        <>
            {/* Main Post Details Container */}
            <div
                className={
                    isAdmin
                        ? "w-full py-2"
                        : "mx-auto w-full max-w-135 py-2"
                }
            >

                {/* Back Button + Post Content */}
                <div className="relative">

                    {/* Back Button */}
                    <button
                        type="button"
                        onClick={() => router.back()}
                        aria-label="Go back"
                        className="absolute left-0 top-0 flex h-8 w-8 items-center justify-center"
                    >
                        <Image
                            src="/assets/icons/back.svg"
                            alt=""
                            width={16}
                            height={16}
                        />
                    </button>

                    {/* Post Column */}
                    <div className="ml-12 min-w-0">

                        {/* Post Header */}
                        <div className="flex items-center gap-3">
                            
                                {/* Profile Picture */}
                                <Link
                                    href={profileHref}
                                    aria-label={`View ${post.name}'s profile`}
                                    className="shrink-0"
                                >
                                    <Image
                                        src={post.avatar || "/assets/icons/profile.svg"}
                                        alt={`${post.name}'s profile picture`}
                                        width={36}
                                        height={36}
                                        className="h-9 w-9 shrink-0 rounded-full object-cover"
                                        unoptimized
                                    />
                                </Link>

                            {/* Author */}
                            <div>
                                <Link
                                    href={profileHref}
                                    className="text-sm font-semibold hover:underline"
                                >
                                    {post.name}
                                </Link>

                                <p className="text-xs">
                                    {post.course}
                                </p>
                            </div>

                            {/* Post Time */}
                            <span className="ml-2 whitespace-nowrap text-xs text-gray-500">
                                {post.time}
                            </span>

                            {/* Admin Report Badge */}
                            {isAdmin && (
                                <span className="ml-auto whitespace-nowrap rounded-full bg-red-500 px-3 py-1 text-[10px] font-semibold text-white">
                                    3 reports
                                </span>
                            )}

                            {/* Post Options */}
                            {!isAdmin && (isOwner ? (
                                <div className="ml-auto flex items-center gap-3">

                                    {/* Pin Post */}
                                    <button
                                        type="button"
                                        onClick={() => setIsPinned((previous) => !previous)}
                                        aria-label={isPinned ? "Unpin post" : "Pin post"}
                                        title={isPinned ? "Unpin post" : "Pin post"}
                                        className={`flex h-7 w-7 items-center justify-center transition-opacity hover:opacity-60 ${
                                            isPinned ? "opacity-100" : "opacity-70"
                                        }`}
                                    >
                                        <Image
                                            src="/assets/icons/pin.svg"
                                            alt=""
                                            width={20}
                                            height={20}
                                            className="h-5 w-5 object-contain"
                                        />
                                    </button>

                                    {/* Edit Post */}
                                    <button
                                        type="button"
                                        onClick={() => openEditPost(post)}
                                        aria-label="Edit post"
                                        title="Edit post"
                                        className="flex h-7 w-7 items-center justify-center hover:opacity-60"
                                    >
                                        <Image
                                            src="/assets/icons/edit.svg"
                                            alt=""
                                            width={20}
                                            height={20}
                                            className="h-5 w-5 object-contain"
                                        />
                                    </button>

                                    {/* Delete Post */}
                                    <button
                                        type="button"
                                        onClick={() => setShowDeleteModal(true)}
                                        aria-label="Delete post"
                                        title="Delete post"
                                        className="flex h-7 w-7 items-center justify-center hover:opacity-60"
                                    >
                                        <Image
                                            src="/assets/icons/delete.svg"
                                            alt=""
                                            width={20}
                                            height={20}
                                            className="h-5 w-5 object-contain"
                                        />
                                    </button>

                                </div>
                            ) : (
                                <div ref={moreMenuRef} className="relative ml-auto">

                                    {/* More Options */}
                                    <button
                                        type="button"
                                        onClick={() => setShowMoreMenu(!showMoreMenu)}
                                        aria-label="More options"
                                        aria-expanded={showMoreMenu}
                                        className="flex h-8 w-8 items-center justify-center"
                                    >
                                        <Image
                                            src="/assets/icons/more.svg"
                                            alt=""
                                            width={23}
                                            height={6}
                                        />
                                    </button>

                                    {/* Report Popup */}
                                    {showMoreMenu && (
                                    <div className="absolute right-0 top-full z-50 mt-1 w-30 rounded-md border border-gray-200 bg-white py-1 shadow-md">
                                        <button
                                        type="button"
                                        onClick={() => {
                                            setShowMoreMenu(false);
                                            setShowReportModal(true);
                                        }}
                                        className="w-full px-4 py-2 text-center text-xs text-gray-700 hover:bg-gray-50"
                                        >
                                            Report
                                        </button>
                                    </div>
                                    )}
                                </div>
                            ))}
                        </div>

                        {/* Post Content */}
                        <div className={isAdmin ? "ml-6 mt-3" : "ml-9 mt-3"}>

                            {/* Post Title */}
                            <h2 className="text-sm font-semibold">
                                {post.title}
                            </h2>

                            {/* Post Description */}
                            {/* Sanitize stored HTML before injecting it into the DOM. */}
                            <div
                                className="mt-4 whitespace-pre-line text-xs leading-relaxed break-words [&_pre]:whitespace-pre-wrap [&_pre]:break-words [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_img]:max-w-full [&_img]:rounded-md"
                                dangerouslySetInnerHTML={{
                                    __html: DOMPurify.sanitize(post.content),
                                }}
                            />

                            {/* Post Images */}
                            {images.length > 0 && (
                                <div
                                    className={`mt-5 grid w-full gap-2 overflow-hidden rounded-sm ${
                                        images.length === 1
                                        ? "h-62.5 grid-cols-1"
                                        : images.length === 2
                                        ? "h-55 grid-cols-2"
                                        : "h-47.5 grid-cols-2 grid-rows-2"
                                    }`}
                                >
                                    {images.slice(0, 3).map((image, index) => (
                                        <button
                                            key={index}
                                            type="button"
                                            onClick={() => setSelectedImageIndex(index)}
                                            className={`relative min-h-0 min-w-0 cursor-zoom-in overflow-hidden bg-gray-50 ${
                                                images.length >= 3 && index === 0
                                                ? "row-span-2"
                                                : ""
                                            }`}
                                            aria-label={`View image ${index + 1} of ${images.length}`}
                                        >
                                            <Image
                                                src={image}
                                                alt={`Attachment ${index + 1} for ${post.title}`}
                                                fill
                                                sizes="(max-width: 768px) 50vw, 300px"
                                                className="object-cover"
                                            />

                                            {/* Overlay for Additional Images */}
                                            {images.length > 3 && index === 2 && (
                                                <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                                                    <span className="text-3xl font-semibold text-white">
                                                        +{images.length - 3}
                                                    </span>
                                                </div>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {/* Attached Files: PDFs and Office files, offered as downloads */}
                            {attachments.length > 0 && (
                                <ul
                                    className="mt-5 space-y-2"
                                    aria-label="Attached files"
                                >
                                    {attachments.map((file) => (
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

                            {/* Post Actions */}
                            <div className="mt-5 flex items-center gap-6">

                                {/* Like */}
                                <button
                                    type="button"
                                    onClick={toggleLike}
                                    aria-pressed={liked}
                                    className="flex shrink-0 items-center gap-2"
                                >
                                    <Image
                                        src={
                                        liked
                                            ? "/assets/icons/like-active.svg"
                                            : "/assets/icons/like.svg"
                                        }
                                        alt=""
                                        width={30}
                                        height={27}
                                    />

                                    <span className="text-sm">
                                        {likes}
                                    </span>
                                </button>

                                {/* Comments Count */}
                                <div className="flex shrink-0 items-center gap-2">
                                    <Image
                                        src="/assets/icons/comment.svg"
                                        alt=""
                                        width={25}
                                        height={24}
                                    />

                                    <span className="text-sm">
                                        {commentCount ?? post.comments}
                                    </span>
                                </div>
                                
                                {/* Admin Attachment Count */}
                                {isAdmin && images.length > 0 && (
                                    <span className="whitespace-nowrap text-xs text-gray-600">
                                        · {images.length} {images.length === 1 ? "Attachment" : "Attachments"}
                                    </span>
                                )}

                                {!isAdmin && (
                                    <>                 
                                        {/* Bookmark */}
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                if (isSaving) return;

                                                setIsSaving(true);

                                                try {
                                                    if (saved) {
                                                        await unsavePost(post.id);
                                                    } else {
                                                        await savePost(post.id);
                                                    }
                                                } catch (error) {
                                                    console.error("Failed to update saved note:", error);
                                                    alert(
                                                        error instanceof Error
                                                            ? error.message
                                                            : "Failed to update saved note."
                                                    );
                                                } finally {
                                                    setIsSaving(false);
                                                }
                                            }}
                                            disabled={isSaving}
                                            aria-pressed={saved}
                                            aria-label={saved ? "Unsave post" : "Save post"}
                                            className="ml-auto"
                                        >
                                            <Image
                                                src={
                                                saved
                                                    ? "/assets/icons/bookmark-active.svg"
                                                    : "/assets/icons/bookmark.svg"
                                                }
                                                alt=""
                                                width={23}
                                                height={29}
                                            />
                                        </button>

                                        {/* Share */}
                                        <button
                                            type="button"
                                            onClick={() => handleShare()}
                                            aria-label="Share post"
                                            title="Share post"
                                            className="cursor-pointer"
                                        >
                                            <Image
                                                src="/assets/icons/share.svg"
                                                alt=""
                                                width={24}
                                                height={24}
                                            />
                                        </button>
                                    </>
                                )}
                            </div>

                            {/* Admin Moderation Actions */}
                            {isAdmin && adminActions && (
                                <div className="mt-4 rounded-sm border border-gray-200 bg-[#F7FAF8] px-3 py-2">
                                    {adminActions}
                                </div>
                            )}

                            {/* Comments */}
                            {isAdmin && (
                                <h3 className="mb-4 mt-7 text-sm font-semibold text-[#303a36]">
                                    Comments ({commentCount ?? post.comments})
                                </h3>
                            )}

                            <PostComments
                                postId={String(post.id)}
                                course={post.course}
                                mode={mode}
                                onShare={handleShare}
                                onReport={() => setShowReportModal(true)}
                                onCommentCountChange={setCommentCount}
                                onOpenCommentMenu={() => setShowMoreMenu(false)}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Image Preview Modal */}
            {selectedImageIndex !== null && images.length > 0 && (
                <ImagePreview
                    images={images}
                    initialIndex={selectedImageIndex}
                    alt={`Attachment for ${post.title}`}
                    onClose={() => setSelectedImageIndex(null)}
                />
            )}

            {/* Report Modal */}
            <ReportModal
                isOpen={showReportModal}
                onClose={() => setShowReportModal(false)}
                postId={String(post.id)}
            />

            {/* Delete Note Modal */}
            {isOwner && (
                <DeleteNoteModal
                    isOpen={showDeleteModal}
                    onClose={() => setShowDeleteModal(false)}
                    onConfirm={handleDeletePost}
                />
            )}
        </>
    );
}