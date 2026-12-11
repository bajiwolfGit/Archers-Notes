"use client";

import { useEffect, useState, type ReactNode } from "react";

import { useRouter } from "next/navigation";

import { authClient } from "@/lib/auth-client";

import Navbar from "./navbar";

import Sidebar from "./sidebar";

import PostNotesModal from "@/components/posts/post-notes-modal";

import { PostsProvider, usePosts } from "@/context/posts-context";

import { QuizzesProvider } from "@/context/quizzes-context";

import { SavedNotesProvider } from "@/context/saved-notes-context";

import { SavedCoursesProvider } from "@/context/saved-courses-context";

interface MainLayoutProps {
    children: ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
    const router = useRouter();
    const { data: session, isPending } = authClient.useSession();

    useEffect(() => {
        if (!isPending && !session?.user) {
            router.replace("/");
        }
    }, [session, isPending, router]);

    // Prevent protected content from rendering before authentication is checked.
    if (isPending || !session?.user) {
        return null;
    }

    return (
        <PostsProvider>
            <QuizzesProvider>
                <SavedNotesProvider>
                    <SavedCoursesProvider>
                        <MainLayoutContent>{children}</MainLayoutContent>
                    </SavedCoursesProvider>
                </SavedNotesProvider>
            </QuizzesProvider>
        </PostsProvider>
    );
}

function MainLayoutContent({ children }: MainLayoutProps) {
    
    const [postNotesOpen, setPostNotesOpen] = useState(false);

    const {
		editingPost,
		closeEditPost,
		editingDraft,
		closeEditDraft,
	} = usePosts();

    function handleOpenPostNotes() {

        closeEditPost();
        
        closeEditDraft();
        
        setPostNotesOpen(true);
    }

    function handleCloseModal() {
        
        setPostNotesOpen(false);
		
        closeEditPost();
		
        closeEditDraft();
    }

    return (
        <div className="min-h-screen bg-white">

            <div className="sticky top-0 z-50 bg-white">
                <Navbar />
            </div>

            <div className="flex">

                <div className="sidebar-scroll sticky top-16.5 h-[calc(100vh-66px)] shrink-0 overflow-y-auto">
                    <Sidebar
                        onOpenPostNotes={handleOpenPostNotes}
                    />
                </div>

                <main className="min-w-0 flex-1">
                    {children}
                </main>

            </div>

            {(postNotesOpen || editingPost || editingDraft) && (
                <PostNotesModal
                    
					key={
						editingPost
							? `post-${editingPost.id}`
							: editingDraft
							? `draft-${editingDraft.id}`
							: "new"
					}

					editingPost={editingPost}
					
                    editingDraft={editingDraft}
					
                    onClose={handleCloseModal}
				/>
			)}

        </div>
    );
}