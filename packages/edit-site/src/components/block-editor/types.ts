export interface NavigateToEntityRecordParams {
	postId: number | string;
	postType: string;
	/**
	 * The canvas viewport to open the entity in, such as `mobile`.
	 */
	viewport?: string;
}
