import type { BlockEditProps } from '@wordpress/blocks';
import type { CSSProperties } from 'react';

export interface SiteLogoAttributes extends Record< string, unknown > {
	width?: number;
	height?: number;
	isLink: boolean;
	linkTarget: string;
	shouldSyncIcon?: boolean;
	align?: string;
}

export interface SiteLogoMedia {
	id?: number;
	url?: string;
	alt_text?: string;
	source_url?: string;
	slug?: string;
	media_details?: {
		sizes?: {
			full?: {
				file?: string;
			};
		};
	};
}

export interface SiteLogoStyleProps {
	className?: string;
	style?: CSSProperties;
}

export interface SiteLogoProps {
	alt?: string;
	attributes: SiteLogoAttributes;
	borderProps: SiteLogoStyleProps;
	shadowProps: SiteLogoStyleProps;
	className?: string;
	isSelected: boolean;
	setAttributes: BlockEditProps< SiteLogoAttributes >[ 'setAttributes' ];
	setLogo: ( newValue?: number | null, shouldForceSync?: boolean ) => void;
	logoUrl: string;
	siteUrl?: string;
	logoId?: number;
	iconId?: number;
	setIcon: ( newValue?: number | null ) => void;
	canUserEdit?: boolean;
}
