import type { Loss } from '../core/types.ts';

/** In the file, but not as in the post. */
const DIFFERS = new Set( [
	'blank-paragraph',
	'change-rewritten',
	'comment-anchor',
	'export-differs',
	'external-content',
	'field-result',
	'field-text',
	'followed-change',
	'image-linked',
	'list-number',
	'macros',
	'mark-taken-over',
	'move-split',
	'undecided-change',
] );

/** Not in the file, from the post or from the original. */
const MISSING = new Set( [
	'block-settings',
	'cell-edit',
	'comment-table',
	'embedded-file',
	'footnote-edit',
	'footnote-edit-table',
	'hidden-content',
	'image',
	'image-edit',
	'label-edit',
	'link-address',
	'link-target',
	'list-start',
	'nested-change',
	'not-kept',
	'table-edited',
	'table-format-lost',
	'table-rebuilt',
	'text-format',
] );

/**
 * A block Word has nothing for. Its text or the blocks in it are in the file,
 * unless its code ends in `:left-out`.
 *
 * @param code Code of the message.
 */
const isBlock = ( code: string ) => code.startsWith( 'block:' );
const isLeftOut = ( code: string ) =>
	isBlock( code ) && code.endsWith( ':left-out' );

export interface ExportGroups {
	missing: Loss[];
	differs: Loss[];
	/** Of a kind this list does not know, so nothing more is claimed. */
	other: Loss[];
}

/**
 * Sorts the messages of an export under their headings. Every message is in
 * exactly one group, also one of a kind that is newer than this list.
 *
 * @param losses What the converter reported.
 */
export function groupLosses( losses: Loss[] ): ExportGroups {
	const groups: ExportGroups = { missing: [], differs: [], other: [] };
	for ( const loss of losses ) {
		const code = String( loss.code );
		if ( MISSING.has( code ) || isLeftOut( code ) ) {
			groups.missing.push( loss );
		} else if (
			loss.severity === 'preserved' ||
			DIFFERS.has( code ) ||
			isBlock( code )
		) {
			groups.differs.push( loss );
		} else {
			groups.other.push( loss );
		}
	}
	// What concerns safety is read first.
	const isSafety = ( { code }: Loss ) => code === 'external-content';
	groups.differs = [
		...groups.differs.filter( isSafety ),
		...groups.differs.filter( ( loss ) => ! isSafety( loss ) ),
	];
	return groups;
}
