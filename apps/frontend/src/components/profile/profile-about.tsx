"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import type { ProfileData } from "./profile-types";
import { API_URL } from "@/lib/posts-api";

interface ProfileAboutProps {
    profile: ProfileData;
    isOwnProfile?: boolean;
}

type SocialPlatform = "linkedin" | "github" | "website";

const socialPlatforms: {
    key: SocialPlatform;
    name: string;
}[] = [
    { key: "linkedin", name: "LinkedIn" },
    { key: "github", name: "GitHub" },
    { key: "website", name: "Website" },
];

function getAccountAge(createdAt: string): string {
    if (!createdAt) return "Unknown";

    const created = new Date(createdAt);

    if (Number.isNaN(created.getTime())) return "Unknown";

    const now = new Date();

    let months =
        (now.getFullYear() - created.getFullYear()) * 12 +
        (now.getMonth() - created.getMonth());

    if (now.getDate() < created.getDate()) months--;

    if (months < 0) return "Unknown";
    if (months === 0) return "Less than a month";

    const years = Math.floor(months / 12);
    const remainingMonths = months % 12;

    if (years === 0) {
        return `${months} ${months === 1 ? "month" : "months"}`;
    }

    if (remainingMonths === 0) {
        return `${years} ${years === 1 ? "year" : "years"}`;
    }

    return `${years} ${years === 1 ? "year" : "years"} ${remainingMonths} ${
        remainingMonths === 1 ? "month" : "months"
    }`;
}

export default function ProfileAbout({
    profile,
    isOwnProfile = true,
}: ProfileAboutProps) {
    const [showLinkForm, setShowLinkForm] = useState(false);
    const [selectedPlatform, setSelectedPlatform] =
        useState<SocialPlatform>("linkedin");
    const [newLink, setNewLink] = useState("");
    const [editingPlatform, setEditingPlatform] =
        useState<SocialPlatform | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [linkError, setLinkError] = useState<string | null>(null);

    const [socialLinks, setSocialLinks] = useState( profile.social_links ?? {} );

	useEffect(() => {
		setSocialLinks(profile.social_links ?? {});
	}, [profile.social_links]);

    async function saveSocialLinks(
		updatedLinks: Record<string, string>
	): Promise<boolean> {
        setIsSaving(true);
        setLinkError(null);

        try {
			const response = await fetch(`${API_URL}/users/me`, {
				method: "PATCH",
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					social_links: updatedLinks,
				}),
			});

			if (!response.ok) {
				throw new Error("Failed to save social links.");
			}

			setSocialLinks(updatedLinks);
			return true;
		} catch (error) {
			console.error("Error saving social links:", error);
			setLinkError("Unable to save social links. Please try again.");
			return false;
		} finally {
			setIsSaving(false);
		}
    }

	function getAvailablePlatform(): SocialPlatform | null {
		return (
			socialPlatforms.find(
				(platform) => !socialLinks[platform.key]
			)?.key ?? null
		);
	}

    async function handleSaveLink() {
		const trimmedLink = newLink.trim();

		if (!trimmedLink) {
			setLinkError("Please enter a URL.");
			return;
		}

		let normalizedLink = trimmedLink;

		if (!/^https?:\/\//i.test(normalizedLink)) {
			normalizedLink = `https://${normalizedLink}`;
		}

		try {
			const parsedUrl = new URL(normalizedLink);

			if (!parsedUrl.hostname.includes(".")) {
				setLinkError("Please enter a valid URL.");
				return;
			}
		} catch {
			setLinkError("Please enter a valid URL.");
			return;
		}

		const updatedLinks = {
			...socialLinks,
			[selectedPlatform]: normalizedLink,
		};

		const saved = await saveSocialLinks(updatedLinks);

		if (saved) {
			setNewLink("");
			setShowLinkForm(false);
			setEditingPlatform(null);
		}
	}

    function handleEditLink(platform: SocialPlatform) {
        setSelectedPlatform(platform);
        setNewLink(socialLinks[platform] ?? "");
        setEditingPlatform(platform);
        setShowLinkForm(true);
        setLinkError(null);
    }

    function handleRemoveLink(platform: SocialPlatform) {
        const updatedLinks = { ...socialLinks };
        delete updatedLinks[platform];

        void saveSocialLinks(updatedLinks);
    }

    function handleCancelLinkForm() {
        setShowLinkForm(false);
        setNewLink("");
        setEditingPlatform(null);
        setLinkError(null);
    }

    return (
        <aside className="w-full rounded-sm border border-gray-200 bg-white p-5">
            {/* About */}
            <section>
                <h2 className="text-sm font-semibold text-[#343B36]">
                    About
                </h2>

                <p className="mt-4 text-xs leading-relaxed text-gray-700">
                    {profile.bio || "No bio added yet."}
                </p>
            </section>

            <hr className="my-5 border-gray-200" />

            {/* Social Links */}
            <section>
                <h2 className="text-sm font-semibold text-[#343B36]">
                    Social Links
                </h2>

                <div className="mt-4 space-y-4">
                    {socialPlatforms.map((platform) => {
                        const url = socialLinks[platform.key];

                        if (!url) return null;

                        return (
                            <div
                                key={platform.key}
                                className="flex items-center gap-3"
                            >
                                {platform.key === "linkedin" ? (
                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-[#0A66C2] text-xs font-bold text-white">
                                        in
                                    </span>
                                ) : platform.key === "github" ? (
                                    <Image
                                        src="/assets/icons/socials/github.svg"
                                        alt="GitHub"
                                        width={24}
                                        height={24}
                                    />
                                ) : (
                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center text-xl">
                                        ↗
                                    </span>
                                )}

                                <a
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-w-0 flex-1 truncate text-xs text-gray-700 hover:text-[#00A651] hover:underline"
                                >
                                    {platform.name}
                                </a>

                                {isOwnProfile && (
                                    <div className="flex shrink-0 gap-2">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleEditLink(platform.key)
                                            }
											disabled={isSaving}
                                            className="text-xs text-gray-500 hover:text-[#00A651]"
                                        >
                                            Edit
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleRemoveLink(platform.key)
                                            }
                                            disabled={isSaving}
                                            className="text-xs text-red-500 hover:text-red-700"
                                        >
                                            Remove
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {socialPlatforms.every(
                        (platform) => !socialLinks[platform.key]
                    ) && (
                        <p className="text-xs text-gray-400">
                            No social links added yet.
                        </p>
                    )}
                </div>

                {isOwnProfile && (
                    <>
                        {!showLinkForm ? (
                            <button
								type="button"
								onClick={() => {
									const availablePlatform = getAvailablePlatform();

									if (!availablePlatform) return;

									setSelectedPlatform(availablePlatform);
									setNewLink("");
									setEditingPlatform(null);
									setShowLinkForm(true);
									setLinkError(null);
								}}
								disabled={isSaving || !getAvailablePlatform()}
								className="mt-5 rounded-full border border-[#343B36] px-4 py-1.5 text-xs hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
							>
								+ Add Social Link
							</button>
                        ) : (
                            <div className="mt-4 space-y-2">
                                <select
                                    value={selectedPlatform}
                                    onChange={(event) => {
                                        const platform = event.target
                                            .value as SocialPlatform;

                                        setSelectedPlatform(platform);
                                        setNewLink(
                                            socialLinks[platform] ?? ""
                                        );
                                    }}
                                    disabled={editingPlatform !== null}
                                    className="w-full rounded border border-gray-300 px-2 py-2 text-xs"
                                >
                                    {socialPlatforms.map((platform) => (
                                        <option
                                            key={platform.key}
                                            value={platform.key}
                                            disabled={
                                                !!socialLinks[platform.key] &&
                                                editingPlatform !== platform.key
                                            }
                                        >
                                            {platform.name}
                                        </option>
                                    ))}
                                </select>

                                <input
                                    type="url"
                                    value={newLink}
                                    onChange={(event) =>
                                        setNewLink(event.target.value)
                                    }
                                    placeholder="Enter URL"
                                    className="w-full rounded border border-gray-300 px-2 py-2 text-xs"
                                />

                                {linkError && (
                                    <p className="text-xs text-red-500">
                                        {linkError}
                                    </p>
                                )}

                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={handleSaveLink}
                                        disabled={isSaving}
                                        className="rounded bg-[#00A651] px-3 py-1 text-xs text-white disabled:opacity-50"
                                    >
                                        {isSaving ? "Saving..." : "Save"}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleCancelLinkForm}
                                        disabled={isSaving}
                                        className="rounded border px-3 py-1 text-xs"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}

                {linkError && !showLinkForm && (
                    <p className="mt-2 text-xs text-red-500">{linkError}</p>
                )}
            </section>

            <hr className="my-5 border-gray-200" />

            {/* Account Statistics */}
            <section className="grid grid-cols-2 gap-4">
                <div>
                    <p className="text-sm font-semibold">
                        {profile.contributions}
                    </p>
                    <p className="text-xs text-gray-400">
                        Contributions
                    </p>
                </div>

                <div>
                    <p className="text-sm font-semibold">
                        {isOwnProfile ? profile.savedNotes : "—"}
                    </p>
                    <p className="text-xs text-gray-400">
                        Saved Notes
                    </p>
                </div>

                <div className="col-span-2">
                    <p className="text-sm font-semibold">
                        {getAccountAge(profile.createdAt)}
                    </p>
                    <p className="text-xs text-gray-400">
                        Account Age
                    </p>
                </div>
            </section>

            <hr className="my-5 border-gray-200" />

            {/* Courses */}
            <section>
                <h2 className="mb-3 text-sm font-semibold text-[#343B36]">
                    Courses
                </h2>

                <div className="space-y-2 pl-2 text-xs text-gray-700">
                    {profile.courses.length > 0 ? (
                        profile.courses.map((course) => (
                            <p key={course.course_id}>
                                {course.code}
                            </p>
                        ))
                    ) : (
                        <p className="text-gray-400">
                            No courses added yet.
                        </p>
                    )}
                </div>
            </section>
        </aside>
    );
}