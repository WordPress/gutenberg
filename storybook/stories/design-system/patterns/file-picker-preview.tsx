import { SnackbarList } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { createId } from './selected-file';
import previewStyles from './file-picker-preview.module.css';

/*
 * Helpers for the preview only: a snackbar list and a stand-in for the
 * request that imports a pattern.
 */

/**
 * A local snackbar list, so the preview is self-contained. In a WordPress
 * screen, create the notice with `core/notices` and `type: 'snackbar'`, and
 * the screen's existing snackbar region shows it.
 */
export function useSnackbars() {
	const [ notices, setNotices ] = useState<
		Array< { id: string; content: string } >
	>( [] );
	function show( content: string ) {
		// A new id makes the list show the snackbar again for a repeat.
		setNotices( [ { id: createId(), content } ] );
	}

	const list = (
		<SnackbarList
			className={ previewStyles.snackbars }
			notices={ notices }
			onRemove={ ( id ) =>
				setNotices( ( current ) =>
					current.filter( ( notice ) => notice.id !== id )
				)
			}
		/>
	);

	// Hide an earlier confirmation, so it isn't read as the latest result.
	function hide() {
		setNotices( [] );
	}

	return { show, hide, list };
}

type Pattern = { title: string; content: string };

/**
 * Reads a pattern exported as JSON, and checks its fields like the Patterns
 * screen does before it saves a pattern. Returns `undefined` when the file
 * can't be read or isn't a pattern.
 *
 * @param file The chosen file.
 */
export async function readPattern( file: File ) {
	try {
		const data = JSON.parse( await file.text() );
		if (
			data?.__file === 'wp_block' &&
			typeof data.title === 'string' &&
			typeof data.content === 'string' &&
			data.title &&
			data.content &&
			( ! data.syncStatus || typeof data.syncStatus === 'string' )
		) {
			return data as Pattern;
		}
	} catch {
		// A file that can't be read, or isn't JSON, isn't a pattern either.
	}
	return undefined;
}

/**
 * Stands in for the request that saves a pattern.
 *
 * @param pattern The pattern to save.
 */
export function savePattern( pattern: Pattern ) {
	return new Promise< Pattern >( ( resolve ) =>
		setTimeout( () => resolve( pattern ), 1500 )
	);
}
