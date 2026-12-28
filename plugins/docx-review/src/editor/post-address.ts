/**
 * The address links within the site are relative to: that of the post, for a
 * draft the one it gets once published. Without what follows a `?`, which such
 * links never need, and which could let someone in, such as the key of a
 * preview.
 *
 * @param permalink From the editor, or null for a post without an address.
 * @return Address, or undefined if there is none.
 */
export function postAddress( permalink?: string | null ): string | undefined {
	try {
		const { protocol, origin, pathname } = new URL( permalink ?? '' );
		return /^https?:$/.test( protocol ) ? origin + pathname : undefined;
	} catch {
		return undefined;
	}
}
