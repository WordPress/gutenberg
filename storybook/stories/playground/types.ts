import type { ComponentProps, Ref } from 'react';
import type { BlockEditorProvider } from '@wordpress/block-editor';
import type { Block } from '@wordpress/blocks';

export interface EditorProps {
	/**
	 * The text direction picked in the Storybook toolbar, which selects the
	 * content styles.
	 */
	direction?: 'ltr' | 'rtl';
}

export interface EditorZoomOutProps extends EditorProps {
	/**
	 * The zoom level in percent. Without one, the canvas scales to fit.
	 */
	zoomLevel?: number;
}

/**
 * The value kept in the undo history of the undo and redo playground.
 */
export interface EditorHistoryValue {
	blocks: Block[];
	selection?: ComponentProps< typeof BlockEditorProvider >[ 'selection' ];
}

export interface IframePortalProps extends Omit<
	ComponentProps< 'iframe' >,
	'ref'
> {
	/**
	 * The ref of the iframe element.
	 */
	iframeRef?: Ref< HTMLIFrameElement >;
}
