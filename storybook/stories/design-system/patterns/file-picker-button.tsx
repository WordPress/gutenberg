import type { FormEvent } from 'react';
import { speak } from '@wordpress/a11y';
import { FormFileUpload } from '@wordpress/components';
import { flushSync, useId, useRef, useState } from '@wordpress/element';
import { Button, Fieldset, Stack } from '@wordpress/ui';
import {
	FilePickerError,
	formatFileSize,
	getExtension,
	isolate,
	SelectedFile,
} from './selected-file';
import { readPattern, savePattern, useSnackbars } from './file-picker-preview';

const MAX_FILE_SIZE = 1024 * 1024;

export function FilePickerButton() {
	const [ file, setFile ] = useState< File >();
	const [ error, setError ] = useState( '' );
	const [ isImporting, setIsImporting ] = useState( false );
	const chooseRef = useRef< HTMLButtonElement >( null );
	const removeRef = useRef< HTMLButtonElement >( null );
	const descriptionId = useId();
	const errorId = useId();
	const snackbars = useSnackbars();

	async function onSubmit( event: FormEvent ) {
		event.preventDefault();
		// Hide an earlier confirmation, so it isn't read as this result.
		snackbars.hide();
		if ( ! file ) {
			// Render the error before moving focus, so the button is
			// described by it when it gets focus.
			flushSync( () => setError( 'Choose a pattern file to import.' ) );
			chooseRef.current?.focus();
			return;
		}
		// The import takes a while, and people can move on meanwhile.
		const focusedOnSubmit = event.currentTarget.ownerDocument.activeElement;
		setIsImporting( true );
		setError( '' );
		const pattern = await readPattern( file );
		if ( ! pattern ) {
			flushSync( () => {
				setIsImporting( false );
				setError(
					`Couldn’t read ${ isolate( file.name ) } as a pattern. Choose a pattern exported as JSON.`
				);
			} );
			// The file needs replacing, so move focus to the button that
			// chooses another, as for any invalid field. Leave focus alone if
			// people moved it elsewhere, and let the live region say why.
			if (
				focusedOnSubmit === focusedOnSubmit?.ownerDocument.activeElement
			) {
				chooseRef.current?.focus();
			}
			return;
		}
		try {
			await savePattern( pattern );
		} catch {
			// The file is fine, so keep it, and let people try again.
			setIsImporting( false );
			setError( `Couldn’t import ${ isolate( file.name ) }. Try again.` );
			return;
		}
		// The row is about to go. If its remove button has focus, move focus
		// to the button that chooses a file.
		const removeHadFocus =
			removeRef.current ===
			removeRef.current?.ownerDocument.activeElement;
		flushSync( () => {
			setIsImporting( false );
			setFile( undefined );
		} );
		if ( removeHadFocus ) {
			chooseRef.current?.focus();
		}
		snackbars.show( `Imported “${ pattern.title }” from JSON.` );
	}

	return (
		<form onSubmit={ onSubmit }>
			<Stack direction="column" gap="lg">
				<Fieldset.Root>
					<Fieldset.Legend>Pattern file (Required)</Fieldset.Legend>
					<Stack direction="column" gap="sm">
						<FormFileUpload
							accept=".json,application/json"
							onChange={ ( { currentTarget } ) => {
								const chosen = currentTarget.files?.[ 0 ];
								// Clear the input, so choosing the same file
								// again fires another change.
								currentTarget.value = '';
								if ( ! chosen ) {
									return;
								}
								// `accept` only filters the picker, so check
								// the file, by its type or its extension.
								if (
									chosen.type !== 'application/json' &&
									getExtension(
										chosen.name
									).toLowerCase() !== '.json'
								) {
									snackbars.hide();
									setError(
										`Couldn’t use ${ isolate( chosen.name ) }. Choose a JSON file.`
									);
									return;
								}
								// Reading a file loads all of it, so check its
								// size before the import reads it.
								if ( chosen.size > MAX_FILE_SIZE ) {
									snackbars.hide();
									setError(
										`Couldn’t use ${ isolate( chosen.name ) }. Choose a file up to ${ formatFileSize( MAX_FILE_SIZE ) }.`
									);
									return;
								}
								setFile( chosen );
								setError( '' );
								speak( `${ chosen.name } selected.` );
							} }
							render={ ( { openFileDialog } ) => (
								<Button
									ref={ chooseRef }
									variant="outline"
									tone="neutral"
									disabled={ isImporting }
									aria-describedby={
										error
											? `${ descriptionId } ${ errorId }`
											: descriptionId
									}
									onClick={ openFileDialog }
								>
									Choose file…
								</Button>
							) }
						/>
						{ file && (
							<SelectedFile
								ref={ removeRef }
								file={ file }
								disabled={ isImporting }
								onRemove={ () => {
									speak( `${ file.name } removed.` );
									flushSync( () => {
										setFile( undefined );
										setError( '' );
									} );
									chooseRef.current?.focus();
								} }
							/>
						) }
					</Stack>
					<Fieldset.Description id={ descriptionId }>
						{ `A JSON file exported from another site, up to ${ formatFileSize( MAX_FILE_SIZE ) }.` }
					</Fieldset.Description>
					<FilePickerError id={ errorId } message={ error } />
				</Fieldset.Root>
				<Stack direction="row">
					<Button
						type="submit"
						loading={ isImporting }
						loadingAnnouncement="Importing pattern"
					>
						Import
					</Button>
				</Stack>
			</Stack>
			{ snackbars.list }
		</form>
	);
}
