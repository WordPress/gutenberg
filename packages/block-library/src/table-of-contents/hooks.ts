import type { Block } from '@wordpress/blocks';
import { useEntityBlockEditor, store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { useMemo } from '@wordpress/element';
import { addQueryArgs, removeQueryArgs } from '@wordpress/url';
import type { HeadingData } from './utils';
import type { UseHeadingsOptions } from './types';

const EMPTY_ARRAY: HeadingData[] = [];

/**
 * Flattens a block tree in document order, the same order the server walks
 * the post content in.
 *
 * Blocks omitted from the published content are left out with their inner
 * blocks.
 *
 * @param blocks Blocks to flatten.
 *
 * @return Flat list of blocks.
 */
function flattenBlocks( blocks: Block[] ): Block[] {
	return blocks.flatMap( ( block ) => {
		const metadata = block.attributes?.metadata as
			{ blockVisibility?: unknown } | undefined;

		if ( metadata?.blockVisibility === false ) {
			return [];
		}

		return [ block, ...flattenBlocks( block.innerBlocks ?? [] ) ];
	} );
}

/**
 * Returns the headings to list from a block tree.
 *
 * @param blocks                         Blocks of the post.
 * @param clientId                       Table of Contents block client ID.
 * @param permalink                      Post permalink.
 * @param options
 * @param options.onlyIncludeCurrentPage Whether to only include headings from the current page.
 * @param options.maxLevel               Maximum heading level to include.
 *
 * @return Heading data.
 */
export function getLatestHeadings(
	blocks: Block[],
	clientId: string,
	permalink: unknown,
	{
		onlyIncludeCurrentPage,
		maxLevel,
	}: { onlyIncludeCurrentPage?: boolean; maxLevel?: number }
): HeadingData[] {
	const allBlocks = flattenBlocks( blocks );
	const isPaginated = allBlocks.some(
		( block ) => block.name === 'core/nextpage'
	);

	// If onlyIncludeCurrentPage is true, calculate the page (of a paginated post) this block is part of, so we know which headings to include; otherwise, skip the calculation.
	// A Table of Contents placed outside the post content, in a template,
	// is not part of the post, so it uses the first page.
	let tocPage = 1;

	if ( isPaginated && onlyIncludeCurrentPage ) {
		const tocIndex = allBlocks.findIndex(
			( block ) => block.clientId === clientId
		);

		for ( const block of allBlocks.slice( 0, Math.max( tocIndex, 0 ) ) ) {
			if ( block.name === 'core/nextpage' ) {
				tocPage++;
			}
		}
	}

	const latestHeadings: HeadingData[] = [];

	/** The page (of a paginated post) a heading will be part of. */
	let headingPage = 1;
	let headingPageLink: string | null = null;

	if ( typeof permalink === 'string' ) {
		headingPageLink = isPaginated
			? addQueryArgs( permalink, { page: headingPage } )
			: permalink;
	}

	for ( const block of allBlocks ) {
		if ( block.name === 'core/nextpage' ) {
			headingPage++;

			// If we're only including headings from the current page (of
			// a paginated post), then exit the loop if we've reached the
			// pages after the one with the Table of Contents block.
			if ( onlyIncludeCurrentPage && headingPage > tocPage ) {
				break;
			}

			if ( typeof permalink === 'string' ) {
				headingPageLink = addQueryArgs(
					// @ts-expect-error `removeQueryArgs` takes the keys as rest params; the array coerces to `page`.
					removeQueryArgs( permalink, [ 'page' ] ),
					{ page: headingPage }
				);
			}
		}
		// If we're including all headings or we've reached headings on
		// the same page as the Table of Contents block, add them to the
		// list.
		else if ( ! onlyIncludeCurrentPage || headingPage === tocPage ) {
			if ( block.name === 'core/heading' ) {
				const headingAttributes = block.attributes as {
					content?: string;
					level: number;
					anchor?: string;
				};

				// Skip headings that are deeper than maxLevel
				if ( maxLevel && headingAttributes.level > maxLevel ) {
					continue;
				}

				const canBeLinked =
					typeof headingPageLink === 'string' &&
					typeof headingAttributes.anchor === 'string' &&
					headingAttributes.anchor !== '';

				latestHeadings.push( {
					// Convert line breaks to spaces, and get rid of HTML tags in the headings.
					// Inline math keeps its LaTeX source in a MathML annotation,
					// which browsers don't display, so leave it out too. Leave
					// out footnote numbers, which aren't part of the heading text.
					content: stripHTML(
						headingAttributes
							.content!.replace( /(<br *\/?>)+/g, ' ' )
							.replace(
								/<annotation(\s[^>]*)?>[\s\S]*?<\/annotation>/g,
								''
							)
							.replace(
								/<sup\s[^>]*\bdata-fn=[^>]*>[\s\S]*?<\/sup>/g,
								''
							)
					),
					level: headingAttributes.level,
					link: canBeLinked
						? `${ headingPageLink }#${ headingAttributes.anchor }`
						: null,
				} );
			}
		}
	}

	return latestHeadings;
}

/**
 * Returns the headings of the post given by the block context, including
 * unsaved edits.
 *
 * @param options
 * @param options.clientId               Table of Contents block client ID.
 * @param options.postId                 Post ID from the block context.
 * @param options.postType               Post type from the block context.
 * @param options.onlyIncludeCurrentPage Whether to only include headings from the current page.
 * @param options.maxLevel               Maximum heading level to include.
 *
 * @return Heading data.
 */
export function useHeadings( {
	clientId,
	postId,
	postType,
	onlyIncludeCurrentPage,
	maxLevel,
}: UseHeadingsOptions ): HeadingData[] {
	const [ blocks ] = useEntityBlockEditor( 'postType', postType!, {
		id: postId,
	} );
	const permalink = useSelect(
		( select ) =>
			postId
				? (
						select( coreStore ).getEditedEntityRecord(
							'postType',
							postType!,
							postId
						) as { link?: string } | undefined
					 )?.link
				: undefined,
		[ postType, postId ]
	);

	return useMemo( () => {
		if ( ! postId || ! blocks ) {
			return EMPTY_ARRAY;
		}

		return getLatestHeadings( blocks as Block[], clientId, permalink, {
			onlyIncludeCurrentPage,
			maxLevel,
		} );
	}, [
		blocks,
		clientId,
		permalink,
		postId,
		onlyIncludeCurrentPage,
		maxLevel,
	] );
}
