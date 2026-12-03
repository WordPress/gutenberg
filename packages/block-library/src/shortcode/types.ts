import type { NormalizedBlockTransform } from '@wordpress/blocks';

export interface ShortcodeAttributes extends Record< string, unknown > {
	text?: string;
}

export type ShortcodeTransform = Extract<
	NormalizedBlockTransform,
	{ type: 'shortcode' }
>;
