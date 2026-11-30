import { removep, autop } from '@wordpress/autop';
import { getBlockTransforms, rawHandler } from '@wordpress/blocks';
import type {
	BlockTransform,
	BlockType,
	NormalizedBlockTransform,
} from '@wordpress/blocks';
import { next } from '@wordpress/shortcode';
import type { ShortcodeAttrs } from '@wordpress/shortcode';
import type { ShortcodeAttributes } from './types';

type ShortcodeTransform = Extract<
	NormalizedBlockTransform,
	{ type: 'shortcode' }
>;

const getShortcodeFromTransforms = () =>
	getBlockTransforms( 'from' ).filter(
		( transform ): transform is ShortcodeTransform =>
			transform.type === 'shortcode' &&
			transform.blockName !== 'core/shortcode'
	);

// Single-shortcode only: keeps the transform menu honest (one block in, one
// block out) and avoids unmatched shortcodes silently falling back to freeform.
// The target's own `isMatch` must pass too (e.g. Gallery needs `ids`), as it
// does on paste; otherwise the transform falls back to a Shortcode block.
const isSingleShortcode = (
	text: string,
	tag: string,
	isMatch?: ( attrs: ShortcodeAttrs ) => boolean
) => {
	const trimmed = text.trim();
	const match = next( tag, trimmed );
	return (
		!! match &&
		match.index === 0 &&
		match.content.length === trimmed.length &&
		( ! isMatch || isMatch( match.shortcode.attrs ) )
	);
};

const transforms: BlockType< ShortcodeAttributes >[ 'transforms' ] = {
	from: [
		{
			type: 'shortcode',
			// Per "Shortcode names should be all lowercase and use all
			// letters, but numbers and underscores should work fine too.
			// Be wary of using hyphens (dashes), you'll be better off not
			// using them." in https://codex.wordpress.org/Shortcode_API
			// Require that the first character be a letter. This notably
			// prevents footnote markings ([1]) from being caught as
			// shortcodes.
			tag: '[a-z][a-z0-9_-]*',
			attributes: {
				text: {
					type: 'string',
					shortcode: ( attrs, { content } ) => {
						return removep( autop( content ) );
					},
				},
			},
			priority: 20,
		},
	],
	// One `to` transform per registered shortcode-from block. A single transform
	// with a dynamic `blocks` list won't work: `isMatch` runs once per
	// transform, so all targets would surface (or none) regardless of which
	// shortcode tag the block actually contains.
	get to() {
		return getShortcodeFromTransforms().map( ( fromTransform ) => ( {
			type: 'block' as const,
			blocks: [ fromTransform.blockName ],
			isMatch: ( { text = '' }: ShortcodeAttributes ) => {
				return ( [] as string[] )
					.concat( fromTransform.tag )
					.some( ( tag ) =>
						isSingleShortcode( text, tag, fromTransform.isMatch )
					);
			},
			transform: ( { text = '' }: ShortcodeAttributes ) => {
				return rawHandler( { HTML: `<p>${ text.trim() }</p>` } );
			},
		} ) ) as BlockTransform[];
	},
};

export default transforms;
