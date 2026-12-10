// Limits for posts and the files attached to them.
//
// Files are sent as multipart/form-data uploads, stored in the Supabase
// "post-files" bucket, and post_files.file_url keeps each file's public URL.

export const MAX_FILES_PER_POST = 10;

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

// Name of the form field that carries the uploaded files
export const FILES_FIELD = 'files';

// Largest text field (such as the note's body) in a multipart request
export const MAX_TEXT_FIELD_BYTES = 1024 * 1024;

// Largest JSON request body. Posts sent without files can still use JSON, so
// this leaves room for a long note.
export const JSON_BODY_LIMIT = '1mb';
