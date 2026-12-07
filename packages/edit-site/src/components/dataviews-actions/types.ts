/**
 * The fields of a list item that the edit actions read.
 */
export interface PostActionItem {
	id: string | number;
	type: string;
	status?: string;
}

/**
 * The fields of a list item that the revisions action reads.
 */
export interface RevisionableItem extends PostActionItem {
	_links?: {
		'predecessor-version'?: Array< { id?: number } >;
	};
}

/**
 * The options that `useSiteEditorPostActions` passes on to `usePostActions`.
 */
export interface SiteEditorPostActionsOptions< Item > {
	postType: string;
	context?: string;
	onActionPerformed?: ( actionId: string, items: Item[] ) => void;
}
