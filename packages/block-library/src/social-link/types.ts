import type { Dispatch, SetStateAction } from 'react';
import type { BlockEditProps, BlockVariation } from '@wordpress/blocks';

export interface SocialLinkAttributes extends Record< string, unknown > {
	url?: string;
	service?: string;
	label?: string;
	rel?: string;
}

export interface SocialLinkContext {
	openInNewTab?: boolean;
	showLabels?: boolean;
	iconColor?: string;
	iconColorValue?: string;
	iconBackgroundColor?: string;
	iconBackgroundColorValue?: string;
}

export type SocialLinkEditProps = BlockEditProps< SocialLinkAttributes > & {
	context: SocialLinkContext;
};

export interface SocialLinkURLPopoverProps {
	url?: string;
	setAttributes: SocialLinkEditProps[ 'setAttributes' ];
	setPopover: Dispatch< SetStateAction< boolean > >;
	popoverAnchor: HTMLElement | null;
	clientId: string;
}

export interface LinkValidity {
	type: 'invalid';
	message: string;
}

export type SocialLinkVariation = BlockVariation< SocialLinkAttributes >;
