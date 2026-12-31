import { createBlock } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { escapeAttribute, escapeEditableHTML } from '@wordpress/escape-html';

export interface HeadingData {
	/** The plain text content of the heading. */
	content: string;
	/** The heading level. */
	level: number;
	/** Link to the heading. */
	link?: string | null;
}

export interface NestedHeadingData {
	/** The heading content, level, and link. */
	heading: HeadingData;
	/** The sub-headings of this heading, if any. */
	children: NestedHeadingData[] | null;
}

/**
 * Takes a flat list of heading parameters and nests each heading under the
 * closest heading before it that has a shallower level.
 *
 * @param headingList The flat list of headings to nest.
 *
 * @return The nested list of headings.
 */
export function linearToNestedHeadingList(
	headingList: HeadingData[]
): NestedHeadingData[] {
	const nestedHeadingList: NestedHeadingData[] = [];

	// Headings without content are left out before nesting, as they are on
	// the front end, so their sub-headings join the section before them.
	const headings = headingList.filter( ( { content } ) => content !== '' );

	let index = 0;
	while ( index < headings.length ) {
		const heading = headings[ index ];

		// The following headings are children for as long as they are deeper
		// than the current one. A heading at the same level or shallower
		// starts the next node.
		let endOfSlice = index + 1;
		while (
			endOfSlice < headings.length &&
			headings[ endOfSlice ].level > heading.level
		) {
			endOfSlice++;
		}

		const children = linearToNestedHeadingList(
			headings.slice( index + 1, endOfSlice )
		);

		nestedHeadingList.push( {
			heading,
			children: children.length ? children : null,
		} );

		index = endOfSlice;
	}

	return nestedHeadingList;
}

/**
 * Converts a nested heading list into `core/list-item` blocks, with
 * sub-headings nested in a `core/list` block inside their parent item.
 *
 * @param nestedHeadingList The nested list of headings.
 * @param ordered           Whether nested lists are ordered.
 *
 * @return The list item blocks.
 */
export function createListItemBlocks(
	nestedHeadingList: NestedHeadingData[],
	ordered: boolean
): Block[] {
	return nestedHeadingList.map(
		( { heading: { content, link }, children } ) =>
			createBlock(
				'core/list-item',
				{
					// Headings are plain text, and links can carry query args on
					// paginated posts, so both need escaping to become markup.
					content: link
						? `<a href="${ escapeAttribute(
								link
							) }">${ escapeEditableHTML( content ) }</a>`
						: escapeEditableHTML( content ),
				},
				children?.length
					? [
							createBlock(
								'core/list',
								{ ordered },
								createListItemBlocks( children, ordered )
							),
						]
					: []
			)
	);
}
