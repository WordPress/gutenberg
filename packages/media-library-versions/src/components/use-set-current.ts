import { useState } from '@wordpress/element';
import { getErrorMessage, saveCurrentVersion } from '../utils';
import type { ImageVersion } from '../types';

/**
 * Saves the current version and tracks the request.
 *
 * @param onSaved Called with the updated versions.
 */
export function useSetCurrent(
	onSaved: ( versions: ImageVersion[], id: number ) => void
) {
	const [ isBusy, setIsBusy ] = useState( false );
	const [ error, setError ] = useState< string >();

	const setCurrent = async ( id: number ) => {
		if ( isBusy ) {
			return;
		}

		setIsBusy( true );
		setError( undefined );
		try {
			onSaved( await saveCurrentVersion( id ), id );
		} catch ( requestError ) {
			setError( getErrorMessage( requestError ) );
		} finally {
			setIsBusy( false );
		}
	};

	return { isBusy, error, setCurrent };
}
