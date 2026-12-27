import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import type { ResizableBox } from '@wordpress/components';

export type ResizableBoxProps = ComponentProps< typeof ResizableBox >;

export interface FrameSize {
	width: string | number;
	height: string | number;
}

export interface ResizableFrameProps {
	isFullWidth: boolean;
	isOversized: boolean;
	setIsOversized: ( isOversized: boolean ) => void;
	isReady: boolean;
	children: ReactNode;
	/**
	 * The default (unresized) width/height of the frame, based on the space available in the viewport.
	 */
	defaultSize: { width: number; height: number };
	innerContentStyle?: CSSProperties;
}
