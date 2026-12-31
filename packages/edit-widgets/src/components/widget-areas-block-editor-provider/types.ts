import type { ReactNode } from 'react';
import type { uploadMedia } from '@wordpress/media-utils';
import type { LayoutProps } from '../layout/types';

/**
 * The arguments that the block editor calls `mediaUpload` with.
 */
export interface MediaUploadArgs extends Omit<
	Parameters< typeof uploadMedia >[ 0 ],
	'onError'
> {
	onError?: ( message: string ) => void;
}

export interface WidgetAreasBlockEditorProviderProps extends LayoutProps {
	children: ReactNode;
}
