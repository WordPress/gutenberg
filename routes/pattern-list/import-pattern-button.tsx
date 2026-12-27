import { Button as WCButton } from '@wordpress/components';
import { useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useDispatch } from '@wordpress/data';
import { store as patternsStore } from '@wordpress/patterns';
import { unlock } from '@wordpress/routes-lock-unlock';

/**
 * Header trigger for importing patterns from JSON files, or from the zip
 * archive that exporting several patterns creates, offered next to the primary
 * create button.
 *
 * The file reading, validation, pattern creation and notices live in the
 * patterns store action, shared with the classic site editor, so the two
 * imports cannot drift apart.
 */
export default function ImportPatternButton() {
	const inputRef = useRef< HTMLInputElement >( null );
	const [ isImporting, setIsImporting ] = useState( false );
	const { importPatternFiles } = unlock( useDispatch( patternsStore ) );

	return (
		<>
			<WCButton
				variant="secondary"
				size="compact"
				isBusy={ isImporting }
				disabled={ isImporting }
				accessibleWhenDisabled
				onClick={ () => inputRef.current?.click() }
			>
				{ __( 'Import patterns' ) }
			</WCButton>
			<input
				type="file"
				accept=".json,.zip"
				multiple
				hidden
				ref={ inputRef }
				onChange={ async ( event ) => {
					const files = Array.from( event.target.files ?? [] );
					// Allow the same files to be picked again.
					event.target.value = '';
					if ( ! files.length ) {
						return;
					}
					setIsImporting( true );
					try {
						await importPatternFiles( files );
					} finally {
						setIsImporting( false );
					}
				} }
			/>
		</>
	);
}
