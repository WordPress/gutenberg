import type { TemplateItem } from '@wordpress/blocks';

export interface EditorStyle {
	css?: string;
	__unstableType?: string;
}

export interface EditPostSettings {
	styles?: EditorStyle[];
	defaultEditorStyles?: EditorStyle[];
	disableLayoutStyles?: boolean;
	supportsTemplateMode?: boolean;
	template?: TemplateItem[];
	[ key: string ]: unknown;
}

export interface LayoutProps {
	postId: number;
	postType: string;
	settings: EditPostSettings;
	initialEdits?: Record< string, unknown >;
}

export interface HeightConstraints {
	min?: number;
	max?: number;
}

/**
 * The part of the `useDrag` gesture state that the meta boxes pane reads.
 * `useDrag` reaches this package through the private APIs of
 * `@wordpress/components`, which are not typed.
 */
export interface DragGestureState {
	movement: [ number, number ];
	first: boolean;
	last: boolean;
	memo?: { fromHeight: number };
	tap: boolean;
	args: [ onTap?: () => void ];
}

export interface NavigationState {
	currentPostId?: number | string;
	currentPostType?: string;
	onNavigateToPreviousEntityRecord?: () => void;
}

export interface ActionItem {
	id: number | string;
	type: string;
	title?: string | { rendered?: string };
}
