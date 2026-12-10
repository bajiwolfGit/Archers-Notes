/**
 * File: lib/editor-images.ts
 *
 * The rich-text editor embeds new images in its HTML as data URLs. Before a
 * post or comment is saved, these helpers take the images out of the HTML and
 * turn the new ones back into files, so they can be uploaded to the bucket.
 */

// File extensions for images pasted into the editor
const IMAGE_EXTENSIONS: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
};

// The editor embeds new images as data URLs; this turns one back into a
// file so it can be uploaded to the bucket
export function dataUrlToFile(dataUrl: string, index: number): File {
    const comma = dataUrl.indexOf(",");
    // Everything between "data:" and the comma, e.g. "image/png;base64"
    const [mimeType, ...parameters] = dataUrl.slice(5, comma).split(";");
    const content = dataUrl.slice(comma + 1);

    const bytes = parameters.includes("base64")
        ? Uint8Array.from(atob(content), (char) => char.charCodeAt(0))
        : new TextEncoder().encode(decodeURIComponent(content));

    const extension = IMAGE_EXTENSIONS[mimeType] ?? "bin";

    return new File([bytes], `image-${index + 1}.${extension}`, {
        type: mimeType,
    });
}

// Take the images out of the HTML. These are new images (data URLs)
// and images already stored (storedUrls): a draft, or a comment being edited,
// reopens in the editor with its stored images placed back inside the text.
export function splitImages(content: string, storedUrls: string[]) {
    const container = document.createElement("div");
    container.innerHTML = content;

    const imageElements = Array.from(container.querySelectorAll("img")).filter(
        (image) => {
            const src = image.getAttribute("src") ?? "";
            return src.startsWith("data:") || storedUrls.includes(src);
        }
    );

    const images = imageElements.map((image) => image.getAttribute("src")!);

    imageElements.forEach((image) => image.remove());

    return { body: container.innerHTML, images };
}
