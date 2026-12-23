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

function segmentHTMLToShortcodeBlock( HTML: string ): Array< string | Block > {
	// Get all matches.
	const transformsFrom = getBlockTransforms( 'from' ).filter(
		(
			transform
		): transform is NormalizedBlockTransform< BlockShortcodeTransform > =>
			transform.type === 'shortcode'
	);

	// Where each transform continues after a shortcode it doesn't convert. This
	// is per transform, so that the others can still convert what comes before.
	const searchFrom = new Map< ( typeof transformsFrom )[ number ], number >();

	const findMatch = ( transform: ( typeof transformsFrom )[ number ] ) =>
		castArray( transform.tag )
			.map( ( tag ) => next( tag, HTML, searchFrom.get( transform ) ) )
			.filter( ( match ) => match !== undefined )
			.toSorted( ( a, b ) => a.index - b.index )[ 0 ];

	let transformation;
	while (
		( transformation = findTransform(
			transformsFrom,
			( transform ) => !! findMatch( transform )
		) )
	) {
		const match = findMatch( transformation );
		const lastIndex = match.index + match.content.length;
		const beforeHTML = HTML.slice( 0, match.index );
		const afterHTML = HTML.slice( lastIndex );
		searchFrom.set( transformation, lastIndex );

		// A shortcode in the middle of a line stays inline.
		const isLineStart = beforeLineRegexp.test( beforeHTML );
		const isLineEnd = afterLineRegexp.test( afterHTML );
		if ( ! isLineStart && ! isLineEnd ) {
			continue;
		}

		// If a transformation's `isMatch` predicate fails for the inbound
		// shortcode, another transformation may still convert it.
		if (
			transformation.isMatch &&
			! transformation.isMatch( match.shortcode.attrs )
		) {
			continue;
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
			continue;
		}

		// At the start, it moves before the line, which keeps its opening tag.
		if ( isLineStart ) {
			const lineStart = beforeHTML.search( beforeLineRegexp );
			return [
				...segmentHTMLToShortcodeBlock(
					beforeHTML.slice( 0, lineStart )
				),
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

	return [ HTML ];
}

export default segmentHTMLToShortcodeBlock;
