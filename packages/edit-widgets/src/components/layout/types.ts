import type { ComponentProps } from 'react';
import type { __unstableEditorStyles as EditorStyles } from '@wordpress/block-editor';

/**
 * The block editor settings that the widgets screen is initialized with. The
 * whole object is passed on to the block editor, so only the settings that
 * this package reads are listed.
 */
export interface EditWidgetsSettings {
	allowedMimeTypes?: Record< string, string > | null;
	disablePostFormats?: boolean;
	styles?: ComponentProps< typeof EditorStyles >[ 'styles' ];
	[ key: string ]: unknown;
}

export interface LayoutProps {
	blockEditorSettings: EditWidgetsSettings;
}
