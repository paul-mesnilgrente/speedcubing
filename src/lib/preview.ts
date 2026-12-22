/** Number of the pull request this build shows, or null on the real site. Set by the publish workflow. */
export const PREVIEW: string | null = import.meta.env.VITE_PREVIEW || null;

/**
 * Previews share the web address of the real site, and so its storage. A name of their own keeps
 * them from reading, changing or upgrading the user's real times and settings.
 */
export const storageName = (name: string) => (PREVIEW ? `${name}-pr-${PREVIEW}` : name);
