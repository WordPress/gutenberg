export interface NavigateToEntityRecordParams {
	postId: number | string;
	postType: string;
	/**
	 * The canvas viewport to open the entity in, such as `mobile`.
	 */
	viewport?: string;
}

/**
 * The property of an editor style that tells the global styles apart.
 */
export interface EditorStyle {
	isGlobalStyles?: boolean;
}
