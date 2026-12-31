import type { PostActionItem } from '../dataviews-actions/types';

/**
 * The entity that the editor renders, as resolved from the current route.
 */
export interface EditedEntity {
	isReady: boolean;
	postType?: string;
	postId?: string | number;
	/**
	 * The post that the entity is the template of, if there is one.
	 */
	context?: {
		postType?: string;
		postId?: string | number;
	};
}

/**
 * The properties of the current location that the back button reads.
 */
export interface EditorLocation {
	path: string;
	name: string;
}

/**
 * An item that a post action was performed on, with the title that the notice
 * of a duplicated post reads.
 */
export type ActionPerformedItem = PostActionItem & {
	title: string | { rendered: string };
};

export interface BackButtonFillProps {
	length: number;
}

export interface EditSiteEditorProps {
	isHomeRoute?: boolean;
	renderingMode?: string;
}
