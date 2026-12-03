import { FormFileUpload } from '@wordpress/components';
import { useId, useState } from '@wordpress/element';
import { Button, Stack, Text } from '@wordpress/ui';
import { FilePickerError, formatFileSize, isolate } from './selected-file';
import { readPattern, savePattern, useSnackbars } from './file-picker-preview';
import styles from './file-picker.module.css';

const MAX_FILE_SIZE = 1024 * 1024;

export function FilePickerImport() {
	const [ isImporting, setIsImporting ] = useState( false );
	const [ error, setError ] = useState( '' );
	const descriptionId = useId();
	const errorId = useId();
	const snackbars = useSnackbars();

	async function importFile( file: File ) {
		setIsImporting( true );
		setError( '' );
		// Hide an earlier confirmation, so it isn't read as this result.
		snackbars.hide();
		try {
			const pattern = await readPattern( file );
			if ( ! pattern ) {
				setError(
					`Couldn’t read ${ isolate( file.name ) } as a pattern. Choose a pattern exported as JSON.`
				);
				return;
			}
			await savePattern( pattern );
			snackbars.show( `Imported “${ pattern.title }” from JSON.` );
		} catch {
			setError(
				`Couldn’t import ${ isolate( file.name ) }. Choose the file again to retry.`
			);
		} finally {
			setIsImporting( false );
		}
	}

	return (
		<Stack direction="column" align="flex-start" gap="sm">
			<FormFileUpload
				accept=".json,application/json"
				onChange={ ( { currentTarget } ) => {
					const file = currentTarget.files?.[ 0 ];
					currentTarget.value = '';
					if ( ! file ) {
						return;
					}
					// Reading a file loads all of it, so check its size before
					// the import reads it.
					if ( file.size > MAX_FILE_SIZE ) {
						snackbars.hide();
						setError(
							`Couldn’t import ${ isolate( file.name ) }. Choose a file up to ${ formatFileSize( MAX_FILE_SIZE ) }.`
						);
						return;
					}
					importFile( file );
				} }
				render={ ( { openFileDialog } ) => (
					<Button
						variant="outline"
						tone="neutral"
						loading={ isImporting }
						loadingAnnouncement="Importing pattern"
						aria-describedby={
							error
								? `${ descriptionId } ${ errorId }`
								: descriptionId
						}
						onClick={ openFileDialog }
					>
						Import pattern from JSON…
					</Button>
				) }
			/>
			<Text
				id={ descriptionId }
				variant="body-sm"
				className={ styles.weak }
			>
				{ `A pattern exported as JSON, up to ${ formatFileSize( MAX_FILE_SIZE ) }.` }
			</Text>
			<FilePickerError id={ errorId } message={ error } />
			{ snackbars.list }
		</Stack>
	);
}
