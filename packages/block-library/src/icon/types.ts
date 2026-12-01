import type { __experimentalUseBorderProps as useBorderProps } from '@wordpress/block-editor';

export type IconAttributes = {
	icon?: string;
	flipHorizontal: boolean;
	flipVertical: boolean;
	rotation: number;
	ariaLabel?: string;
	metadata?: {
		bindings?: {
			icon?: {
				source?: string;
				args?: Record< string, unknown >;
			};
		};
	};
	style?: Parameters< typeof useBorderProps >[ 0 ][ 'style' ];
};

export interface IconRecord {
	name: string;
	label: string;
	content: string;
	collection: string;
	keywords?: string[];
}

export interface IconCollection {
	slug: string;
	label: string;
}

export interface IconGroup {
	slug: string;
	label: string;
	icons: IconRecord[];
}
