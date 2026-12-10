// Limits for comments and the files attached to them.
//
// Files are checked the same way as a post's (see posts/post-files.ts),
// stored in the Supabase "comment-files" bucket, and comment_files.file_url
// keeps each file's public URL. The size limit per file and the name of the
// upload field are the same as for posts (see posts/posts.constants.ts).

export const MAX_FILES_PER_COMMENT = 5;

// Longest comment, counted in characters of its HTML (formatting included)
export const MAX_COMMENT_LENGTH = 10_000;
