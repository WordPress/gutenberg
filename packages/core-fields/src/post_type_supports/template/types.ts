/**
 * The properties of a post the template field reads.
 */
export interface PostWithTemplate {
	id: number | string;
	type: string;
	slug?: string;
	template?: string;
	/**
	 * The templates the theme offers for the post, as slug and title pairs,
	 * including the ones added with the `theme_templates` filters. Only the
	 * post editor sends it.
	 */
	available_templates?: Record< string, string >;
}
