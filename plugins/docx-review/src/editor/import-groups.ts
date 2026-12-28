import type { Loss } from '../core/types.ts';

/** Nothing is hidden or missing: how the suggestions behave until decided. */
const REVIEW = new Set( [
	'cell-lines',
	'combined-authors',
	'combined-marks',
	'combined-paragraph',
	'combined-table',
	'footnote-numbers',
	'moved-row',
	'open-list-number',
] );

export interface ImportGroups {
	/** What Word does when someone opens the file. About safety. */
	unsafe: Loss[];
	review: Loss[];
	lost: Loss[];
	/** Not shown, but in the original file, which an export starts from. */
	kept: Loss[];
}

/**
 * Sorts the messages of an import under their headings. Every message is in
 * exactly one group.
 *
 * @param losses    What the converter reported.
 * @param hasSource Whether the site still has the original file.
 */
export function groupImport(
	losses: Loss[],
	hasSource: boolean
): ImportGroups {
	const groups: ImportGroups = {
		unsafe: [],
		review: [],
		lost: [],
		kept: [],
	};
	for ( const loss of losses ) {
		if ( loss.code === 'external-content' ) {
			groups.unsafe.push( loss );
		} else if ( REVIEW.has( loss.code ) ) {
			groups.review.push( loss );
		} else if ( hasSource && loss.severity === 'preserved' ) {
			groups.kept.push( loss );
		} else {
			groups.lost.push( loss );
		}
	}
	return groups;
}
