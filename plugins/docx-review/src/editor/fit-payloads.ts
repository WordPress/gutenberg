import type { WordPressImport } from '../core/types.ts';
import { resolve } from '../core/resolve.ts';

/** Room for note and author ids that get longer when the server stores them. */
const MARGIN = 4096;

/**
 * Takes out the suggestions that are too large for one WordPress note.
 *
 * Each is rejected, with the ones grouped with it, so the post has the text
 * from before the change, and the report says so.
 *
 * @param imported A converted file.
 * @param max      Largest payload, in bytes.
 * @param message  Sentence for the report.
 */
export function fitPayloads(
	imported: WordPressImport,
	max: number,
	message: string
): WordPressImport {
	const encoder = new TextEncoder();
	const large = imported.notes.filter(
		( { payload } ) =>
			payload &&
			encoder.encode( JSON.stringify( payload ) ).length > max - MARGIN
	);
	if ( ! large.length ) {
		return imported;
	}
	const fitted = resolve(
		imported,
		Object.fromEntries( large.map( ( { id } ) => [ id, 'reject' ] ) )
	);
	const count = imported.notes.length - fitted.notes.length;
	return {
		...imported,
		...fitted,
		losses: [
			...imported.losses,
			{ severity: 'lost', code: 'suggestion-too-large', message, count },
		],
		stats: {
			...imported.stats,
			suggestions: imported.stats.suggestions - count,
		},
	};
}
