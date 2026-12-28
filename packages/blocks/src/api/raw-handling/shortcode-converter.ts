import { next } from '@wordpress/shortcode';
import { createBlock, getBlockTransforms, findTransform } from '../factory';
import { getBlockType } from '../registration';
import { getBlockAttributes } from '../parser/get-block-attributes';
import type {
	Block,
	BlockShortcodeTransform,
	NormalizedBlockTransform,
	ShortcodeTransformAttribute,
} from '../../types';

const castArray = < T >( maybeArray: T | T[] ): T[] =>
	Array.isArray( maybeArray ) ? maybeArray : [ maybeArray ];

const beforeLineRegexp = /(^|\n|<p>|<br\s*\/?>)\s*$/;
const afterLineRegexp = /^\s*($|\n|<\/p>|<br\s*\/?>)/;

type ShortcodeTransform = NormalizedBlockTransform< BlockShortcodeTransform >;

const getShortcodeTransforms = () =>
	getBlockTransforms( 'from' ).filter(
		( transform ): transform is ShortcodeTransform =>
			transform.type === 'shortcode'
	);

// Tags are used as regex sources, so this matches any of the transform's tags.
const getTagPattern = ( { tag }: ShortcodeTransform ) =>
	castArray( tag ).join( '|' );

function segmentHTMLToShortcodeBlock(
	HTML: string,
	lastIndex: number = 0,
	transforms: ShortcodeTransform[] = getShortcodeTransforms()
): Array< string | Block > {
	const transformation = findTransform( transforms, () => true );

	if ( ! transformation ) {
		return [ HTML ];
	}

	const match = next( getTagPattern( transformation ), HTML, lastIndex );

	// `lastIndex` only applies to the current transform. The remaining ones
	// haven't seen the HTML before it.
	if ( ! match ) {
		return segmentHTMLToShortcodeBlock(
			HTML,
			0,
			transforms.filter( ( transform ) => transform !== transformation )
		);
	}

	lastIndex = match.index + match.content.length;
	const beforeHTML = HTML.substr( 0, match.index );
	const afterHTML = HTML.substr( lastIndex );

	// A shortcode in the middle of a line stays inline.
	const isLineStart = beforeLineRegexp.test( beforeHTML );
	const isLineEnd = afterLineRegexp.test( afterHTML );
	if ( ! isLineStart && ! isLineEnd ) {
		return segmentHTMLToShortcodeBlock( HTML, lastIndex, transforms );
	}

	// If a transformation's `isMatch` predicate fails for the inbound
	// shortcode, leave it for the remaining transforms.
	if (
		transformation.isMatch &&
		! transformation.isMatch( match.shortcode.attrs )
	) {
		return segmentHTMLToShortcodeBlock( HTML, lastIndex, transforms );
	}

	let blocks: Block[] = [];
	if ( typeof transformation.transform === 'function' ) {
		// Passing all of `match` as second argument is intentionally broad
		// but shouldn't be too relied upon.
		//
		// See: https://github.com/WordPress/gutenberg/pull/3610#discussion_r152546926
		blocks = ( [] as Block[] ).concat(
			transformation.transform( match.shortcode.attrs, match )
		);
	} else {
		const blockType = getBlockType( transformation.blockName );
		if ( ! blockType ) {
			return [ HTML ];
		}

		// A shortcode transform without its own attributes sources them from
		// the block type it produces.
		const transformAttributes: Record<
			string,
			ShortcodeTransformAttribute
		> = transformation.attributes ?? blockType.attributes;

		const attributes = Object.fromEntries(
			Object.entries( transformAttributes )
				.filter( ( [ , schema ] ) => schema.shortcode )
				// Passing all of `match` as second argument is intentionally broad
				// but shouldn't be too relied upon.
				//
				// See: https://github.com/WordPress/gutenberg/pull/3610#discussion_r152546926
				.map( ( [ key, schema ] ) => [
					key,
					schema.shortcode!( match.shortcode.attrs, match ),
				] )
		);

		const transformationBlockType = {
			...blockType,
			attributes: transformAttributes,
		};

		blocks = [
			createBlock(
				transformation.blockName,
				getBlockAttributes(
					transformationBlockType,
					match.shortcode.content,
					attributes
				)
			),
		];
	}

	// The blocks came from the shortcode, not from saved block markup.
	for ( const block of blocks ) {
		block.originalContent = match.content;
	}

	// On its own line, a shortcode becomes a block.
	if ( isLineStart && isLineEnd ) {
		return [
			...segmentHTMLToShortcodeBlock(
				beforeHTML.replace( beforeLineRegexp, '' )
			),
			...blocks,
			...segmentHTMLToShortcodeBlock(
				afterHTML.replace( afterLineRegexp, '' )
			),
		];
	}

	// Like images, at the start or end of a line it only moves out of the text
	// if its block is aligned.
	if (
		! blocks.every( ( block ) =>
			[ 'left', 'center', 'right' ].includes(
				block.attributes.align as string
			)
		)
	) {
		return segmentHTMLToShortcodeBlock( HTML, lastIndex, transforms );
	}

	// At the start, it moves before the line, which keeps its opening tag.
	if ( isLineStart ) {
		const lineStart = beforeHTML.search( beforeLineRegexp );
		return [
			...segmentHTMLToShortcodeBlock( beforeHTML.slice( 0, lineStart ) ),
			...blocks,
			...segmentHTMLToShortcodeBlock(
				beforeHTML.slice( lineStart ) + afterHTML
			),
		];
	}

	// At the end, it moves after the line.
	return [
		...segmentHTMLToShortcodeBlock( beforeHTML ),
		...blocks,
		...segmentHTMLToShortcodeBlock(
			afterHTML.replace( afterLineRegexp, '' )
		),
	];
}

export default segmentHTMLToShortcodeBlock;
