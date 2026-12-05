import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{f as t,g as n,l as r,r as i,u as a}from"./blocks-BbTB9PPE.js";import{t as o}from"./jsx-runtime-tVL-isdW.js";import{i as s,r as c}from"./react-Ed_aC19P.js";import{r as l,t as u}from"./file-picker-panel.story-CssYY1nW.js";import{r as d,t as f}from"./file-picker-button.story-D290KOIt.js";import{i as p,n as m,t as h}from"./file-picker-drop-zone.story-CCVaGBED.js";import{r as g,t as _}from"./file-picker-import.story-DWU-e7jr.js";import{r as v,t as y}from"./file-picker-menu.story-C53fq697.js";import{r as b,t as x}from"./file-picker-multiple.story-BBHD-DX6.js";import{r as S,t as C}from"./file-picker-upload.story-BpX8R8v3.js";var w;function init_file_picker_button(){return(init_file_picker_button=e((()=>{w=`import type { FormEvent } from 'react';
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
					\`Couldn’t read \${ isolate( file.name ) } as a pattern. Choose a pattern exported as JSON.\`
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
			setError( \`Couldn’t import \${ isolate( file.name ) }. Try again.\` );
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
		snackbars.show( \`Imported “\${ pattern.title }” from JSON.\` );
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
								// \`accept\` only filters the picker, so check
								// the file, by its type or its extension.
								if (
									chosen.type !== 'application/json' &&
									getExtension(
										chosen.name
									).toLowerCase() !== '.json'
								) {
									snackbars.hide();
									setError(
										\`Couldn’t use \${ isolate( chosen.name ) }. Choose a JSON file.\`
									);
									return;
								}
								// Reading a file loads all of it, so check its
								// size before the import reads it.
								if ( chosen.size > MAX_FILE_SIZE ) {
									snackbars.hide();
									setError(
										\`Couldn’t use \${ isolate( chosen.name ) }. Choose a file up to \${ formatFileSize( MAX_FILE_SIZE ) }.\`
									);
									return;
								}
								setFile( chosen );
								setError( '' );
								speak( \`\${ chosen.name } selected.\` );
							} }
							render={ ( { openFileDialog } ) => (
								<Button
									ref={ chooseRef }
									variant="outline"
									tone="neutral"
									disabled={ isImporting }
									aria-describedby={
										error
											? \`\${ descriptionId } \${ errorId }\`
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
									speak( \`\${ file.name } removed.\` );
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
						{ \`A JSON file exported from another site, up to \${ formatFileSize( MAX_FILE_SIZE ) }.\` }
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
`})))()}var T;function init_file_picker_import(){return(init_file_picker_import=e((()=>{T=`import { FormFileUpload } from '@wordpress/components';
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
					\`Couldn’t read \${ isolate( file.name ) } as a pattern. Choose a pattern exported as JSON.\`
				);
				return;
			}
			await savePattern( pattern );
			snackbars.show( \`Imported “\${ pattern.title }” from JSON.\` );
		} catch {
			setError(
				\`Couldn’t import \${ isolate( file.name ) }. Choose the file again to retry.\`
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
							\`Couldn’t import \${ isolate( file.name ) }. Choose a file up to \${ formatFileSize( MAX_FILE_SIZE ) }.\`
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
								? \`\${ descriptionId } \${ errorId }\`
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
				{ \`A pattern exported as JSON, up to \${ formatFileSize( MAX_FILE_SIZE ) }.\` }
			</Text>
			<FilePickerError id={ errorId } message={ error } />
			{ snackbars.list }
		</Stack>
	);
}
`})))()}var E;function init_file_picker_menu(){return(init_file_picker_menu=e((()=>{E=`import { speak } from '@wordpress/a11y';
import { FormFileUpload } from '@wordpress/components';
import { flushSync, useId, useRef, useState } from '@wordpress/element';
import { chevronDown, media, upload } from '@wordpress/icons';
import { Button, Dialog, Fieldset, Icon, Menu, Stack } from '@wordpress/ui';
import {
	FilePickerError,
	FileSummary,
	isolate,
	SelectedFile,
} from './selected-file';
import styles from './file-picker.module.css';
import previewStyles from './file-picker-preview.module.css';

function sampleImage( name: string, from: string, to: string ) {
	const svg = \`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="\${ from }"/><stop offset="1" stop-color="\${ to }"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/></svg>\`;
	return new File( [ svg ], name, { type: 'image/svg+xml' } );
}

// Stand-ins for Media Library items, so the preview works without a site.
const LIBRARY = [
	sampleImage( 'harbor-at-dawn.svg', '#f6c28b', '#3d6c8c' ),
	sampleImage( 'forest-trail.svg', '#a7c957', '#1b4332' ),
	sampleImage( 'city-lights.svg', '#5a189a', '#ff9e00' ),
];

export function FilePickerMenu() {
	const [ file, setFile ] = useState< File >();
	const [ isLibraryOpen, setIsLibraryOpen ] = useState( false );
	const triggerRef = useRef< HTMLButtonElement >( null );
	const [ error, setError ] = useState( '' );
	const descriptionId = useId();
	const errorId = useId();

	function choose( chosen: File ) {
		// \`accept\` only filters the picker, so check the file.
		if ( ! chosen.type.startsWith( 'image/' ) ) {
			setError(
				\`Couldn’t use \${ isolate( chosen.name ) }. Choose an image.\`
			);
			return;
		}
		setFile( chosen );
		setError( '' );
		speak( \`\${ chosen.name } selected.\` );
	}

	return (
		<Fieldset.Root>
			<Fieldset.Legend>Featured image</Fieldset.Legend>
			{ /*
			 * Wrap the whole menu, not the item: the item unmounts when the
			 * menu closes, and the input must stay mounted to report the
			 * selection.
			 */ }
			<FormFileUpload
				accept="image/*"
				onChange={ ( { currentTarget } ) => {
					const chosen = currentTarget.files?.[ 0 ];
					currentTarget.value = '';
					if ( chosen ) {
						choose( chosen );
					}
				} }
				render={ ( { openFileDialog } ) => (
					<Stack direction="column" gap="sm">
						<Menu.Root>
							<Menu.Trigger
								ref={ triggerRef }
								render={
									<Button
										variant="outline"
										tone="neutral"
										className={ styles.select }
										aria-describedby={
											error
												? \`\${ descriptionId } \${ errorId }\`
												: descriptionId
										}
									/>
								}
							>
								Select or add image
								<Icon icon={ chevronDown } />
							</Menu.Trigger>
							<Menu.Popup width="anchor">
								<Menu.Item
									prefix={
										<Menu.PrefixIcon icon={ media } />
									}
									onClick={ () => setIsLibraryOpen( true ) }
								>
									<Menu.ItemLabel>
										Open Media Library…
									</Menu.ItemLabel>
								</Menu.Item>
								<Menu.Item
									prefix={
										<Menu.PrefixIcon icon={ upload } />
									}
									onClick={ openFileDialog }
								>
									<Menu.ItemLabel>Upload…</Menu.ItemLabel>
								</Menu.Item>
							</Menu.Popup>
						</Menu.Root>
						{ file && (
							<SelectedFile
								file={ file }
								onRemove={ () => {
									speak( \`\${ file.name } removed.\` );
									flushSync( () => {
										setFile( undefined );
										setError( '' );
									} );
									triggerRef.current?.focus();
								} }
							/>
						) }
					</Stack>
				) }
			/>
			<Fieldset.Description id={ descriptionId }>
				Choose an image from the Media Library, or upload one.
			</Fieldset.Description>
			<FilePickerError id={ errorId } message={ error } />
			<Dialog.Root
				open={ isLibraryOpen }
				onOpenChange={ setIsLibraryOpen }
			>
				{ /* The menu item that opened the dialog is gone, so return focus to the menu's trigger. */ }
				<Dialog.Popup finalFocus={ triggerRef } size="small">
					<Dialog.Header>
						<Dialog.Title>Media Library</Dialog.Title>
						<Dialog.CloseIconButton />
					</Dialog.Header>
					<Dialog.Content>
						<Stack
							render={ <ul /> }
							// Safari drops the list role when the markers are hidden.
							role="list"
							direction="column"
							gap="sm"
							className={ styles.list }
						>
							{ LIBRARY.map( ( item ) => (
								<li key={ item.name }>
									<Button
										variant="unstyled"
										className={ \`\${ styles.choose } \${ previewStyles.option }\` }
										onClick={ () => {
											choose( item );
											setIsLibraryOpen( false );
										} }
									>
										<FileSummary file={ item } />
									</Button>
								</li>
							) ) }
						</Stack>
					</Dialog.Content>
				</Dialog.Popup>
			</Dialog.Root>
		</Fieldset.Root>
	);
}
`})))()}var D;function init_file_picker_drop_zone(){return(init_file_picker_drop_zone=e((()=>{D=`import type { DragEvent } from 'react';
import { speak } from '@wordpress/a11y';
import { DropZone, FormFileUpload } from '@wordpress/components';
import { flushSync, useId, useRef, useState } from '@wordpress/element';
import { closeSmall, plus } from '@wordpress/icons';
import {
	Button,
	Fieldset,
	Icon,
	IconButton,
	Stack,
	Text,
	VisuallyHidden,
} from '@wordpress/ui';
import {
	FilePickerError,
	FileSummary,
	getExtension,
	isolate,
} from './selected-file';
import styles from './file-picker.module.css';

/**
 * Stops a file dropped beside the drop area, or on a disabled field, from
 * opening in the browser tab.
 *
 * @param event The drag event.
 */
function preventFileNavigation( event: DragEvent< HTMLFieldSetElement > ) {
	if ( event.dataTransfer.types.includes( 'Files' ) ) {
		event.preventDefault();
		if ( event.currentTarget.disabled ) {
			event.dataTransfer.dropEffect = 'none';
		}
	}
}

export function FilePickerDropZone( { disabled = false } ) {
	const [ file, setFile ] = useState< File >();
	const [ error, setError ] = useState( '' );
	const chooseRef = useRef< HTMLButtonElement >( null );
	const descriptionId = useId();
	const errorId = useId();

	function chooseFiles( files: File[] ) {
		if ( ! files.length ) {
			return;
		}
		if ( files.length > 1 ) {
			setError(
				\`Couldn’t use \${ files.length } files. Choose one PNG image.\`
			);
			return;
		}
		const [ chosen ] = files;
		// \`accept\` only filters the picker, and allows both the extension and
		// the MIME type, so check both here too.
		if (
			chosen.type !== 'image/png' &&
			getExtension( chosen.name ).toLowerCase() !== '.png'
		) {
			setError(
				\`Couldn’t use \${ isolate( chosen.name ) }. Choose a PNG image.\`
			);
			return;
		}
		setFile( chosen );
		setError( '' );
		speak( \`\${ chosen.name } selected.\` );
	}

	function removeFile() {
		if ( ! file ) {
			return;
		}
		speak( \`\${ file.name } removed.\` );
		// The remove button goes away, so move focus back to the drop area.
		// Render the change first, so the picker button has its new name,
		// "Add an image", when it gets focus.
		flushSync( () => {
			setFile( undefined );
			setError( '' );
		} );
		chooseRef.current?.focus();
	}

	return (
		<Fieldset.Root
			// The drop target covers the whole field, so the overlay has room for
			// its icon and label, and a file dropped on the legend or description
			// doesn't open in the browser tab.
			className={ styles[ 'drop-target' ] }
			disabled={ disabled }
			onDragOver={ preventFileNavigation }
			onDrop={ preventFileNavigation }
		>
			<Fieldset.Legend>Cover image (Optional)</Fieldset.Legend>
			<FormFileUpload
				accept=".png,image/png"
				onChange={ ( { currentTarget } ) => {
					chooseFiles( Array.from( currentTarget.files ?? [] ) );
					// Clear the input, so choosing the same file again fires
					// another change.
					currentTarget.value = '';
				} }
				render={ ( { openFileDialog } ) => (
					<Stack
						direction="row"
						align="flex-start"
						gap="xs"
						className={ styles.surface }
					>
						<Button
							ref={ chooseRef }
							variant="unstyled"
							className={ styles.choose }
							disabled={ disabled }
							aria-describedby={
								error
									? \`\${ descriptionId } \${ errorId }\`
									: descriptionId
							}
							onClick={ openFileDialog }
						>
							{ file ? (
								<>
									{ /* The button's name starts with its action. The rest comes from the text it shows, so nothing visible is left out. */ }
									<VisuallyHidden render={ <span /> }>
										Replace
									</VisuallyHidden>
									<FileSummary file={ file } />
								</>
							) : (
								<Stack
									render={ <span /> }
									direction="row"
									align="center"
									gap="sm"
								>
									<span className={ styles[ 'prompt-icon' ] }>
										<Icon icon={ plus } />
									</span>
									<Text className={ styles.prompt }>
										Add an image
									</Text>
								</Stack>
							) }
						</Button>
						{ file && (
							<IconButton
								className={ styles.remove }
								icon={ closeSmall }
								label={ \`Remove \${ isolate( file.name ) }\` }
								variant="minimal"
								tone="neutral"
								size="small"
								disabled={ disabled }
								onClick={ removeFile }
							/>
						) }
					</Stack>
				) }
			/>
			{ ! disabled && (
				<DropZone
					label="Drop to use as the cover image"
					onFilesDrop={ chooseFiles }
				/>
			) }
			<Fieldset.Description id={ descriptionId }>
				Drop one PNG here, or choose a file.
			</Fieldset.Description>
			<FilePickerError id={ errorId } message={ error } />
		</Fieldset.Root>
	);
}
`;try{FilePickerDropZone.__docgenInfo={description:``,displayName:`FilePickerDropZone`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/file-picker-drop-zone.tsx`,methods:[],props:{disabled:{defaultValue:{value:`false`},description:``,name:`disabled`,required:!1,tags:{},type:{name:`boolean`}}},tags:{}}}catch{}})))()}var O;function init_file_picker_multiple(){return(init_file_picker_multiple=e((()=>{O=`import type { RefObject } from 'react';
import { speak } from '@wordpress/a11y';
import { DropZone, FormFileUpload } from '@wordpress/components';
import {
	createRef,
	flushSync,
	useId,
	useRef,
	useState,
} from '@wordpress/element';
import { plus } from '@wordpress/icons';
import { Button, Fieldset, Icon, Stack, Text } from '@wordpress/ui';
import {
	createId,
	FilePickerError,
	formatFileSize,
	getExtension,
	isolate,
	SelectedFile,
} from './selected-file';
import styles from './file-picker.module.css';

const ACCEPTED_EXTENSIONS = [ '.pdf', '.jpg', '.jpeg', '.png' ];
const MAX_FILES = 5;
const MAX_FILE_SIZE = 2 * 1024 * 1024;

type Entry = {
	id: string;
	file: File;
	/** The row's remove button, so focus can move to it after a removal. */
	removeRef: RefObject< HTMLButtonElement | null >;
};

function getPrompt( count: number ) {
	if ( count >= MAX_FILES ) {
		return \`\${ MAX_FILES } of \${ MAX_FILES } files added\`;
	}
	return count ? 'Add more files' : 'Add files';
}

export function FilePickerMultiple() {
	const [ entries, setEntries ] = useState< Entry[] >( [] );
	const [ error, setError ] = useState( '' );
	const chooseRef = useRef< HTMLButtonElement >( null );
	const descriptionId = useId();
	const errorId = useId();
	const isFull = entries.length >= MAX_FILES;

	function addFiles( added: File[] ) {
		if ( ! added.length ) {
			return;
		}
		// Check each file, then keep only as many as the field has room for.
		const wrongType: File[] = [];
		const tooLarge: File[] = [];
		const accepted: File[] = [];
		for ( const file of added ) {
			if (
				! ACCEPTED_EXTENSIONS.includes(
					getExtension( file.name ).toLowerCase()
				)
			) {
				wrongType.push( file );
			} else if ( file.size > MAX_FILE_SIZE ) {
				tooLarge.push( file );
			} else {
				accepted.push( file );
			}
		}
		const overLimit = accepted.splice(
			Math.max( 0, MAX_FILES - entries.length )
		);

		// A file can be chosen twice, so give each entry its own key.
		const newEntries = accepted.map( ( file ) => ( {
			id: createId(),
			file,
			removeRef: createRef< HTMLButtonElement >(),
		} ) );
		setEntries( [ ...entries, ...newEntries ] );
		const names = ( files: File[] ) =>
			files.map( ( file ) => isolate( file.name ) ).join( ', ' );
		const messages = [];
		if ( wrongType.length ) {
			messages.push(
				\`Couldn’t add \${ names( wrongType ) }. Choose PDF, JPEG, or PNG files.\`
			);
		}
		if ( tooLarge.length ) {
			messages.push(
				\`Couldn’t add \${ names( tooLarge ) }. Each file can be up to \${ formatFileSize( MAX_FILE_SIZE ) }.\`
			);
		}
		if ( overLimit.length ) {
			messages.push(
				\`Couldn’t add \${ names( overLimit ) }. You can add up to \${ MAX_FILES } files.\`
			);
		}
		setError( messages.join( ' ' ) );
		if ( accepted.length ) {
			speak(
				accepted.length === 1
					? \`\${ accepted[ 0 ].name } added.\`
					: \`\${ accepted.length } files added.\`
			);
		}
	}

	function removeEntry( entry: Entry ) {
		const index = entries.indexOf( entry );
		const remaining = entries.filter( ( item ) => item !== entry );
		// Render the change first, so the button that gets focus already has
		// its new name, such as "Add files".
		flushSync( () => setEntries( remaining ) );
		speak( \`\${ entry.file.name } removed.\` );
		// Move focus to the next file, or the previous one when the last file
		// was removed. Without files left, focus the button that adds them.
		const next = remaining[ index ] ?? remaining[ index - 1 ];
		( next ? next.removeRef.current : chooseRef.current )?.focus();
	}

	return (
		<Fieldset.Root
			// The drop target covers the whole field, so a file dropped on the
			// legend or description doesn't open in the browser tab.
			className={ styles[ 'drop-target' ] }
		>
			<Fieldset.Legend>Supporting documents</Fieldset.Legend>
			<Stack direction="column" gap="sm">
				{ entries.length > 0 && (
					<Stack
						render={ <ul /> }
						// Safari drops the list role when the markers are hidden.
						role="list"
						direction="column"
						gap="sm"
						className={ styles.list }
					>
						{ entries.map( ( entry ) => (
							<li key={ entry.id }>
								<SelectedFile
									ref={ entry.removeRef }
									file={ entry.file }
									onRemove={ () => removeEntry( entry ) }
								/>
							</li>
						) ) }
					</Stack>
				) }
				<FormFileUpload
					multiple
					accept={ ACCEPTED_EXTENSIONS.join( ',' ) }
					onChange={ ( { currentTarget } ) => {
						addFiles( Array.from( currentTarget.files ?? [] ) );
						currentTarget.value = '';
					} }
					render={ ( { openFileDialog } ) => (
						<Stack direction="row" className={ styles.surface }>
							<Button
								ref={ chooseRef }
								variant="unstyled"
								className={ styles.choose }
								disabled={ isFull }
								aria-describedby={
									error
										? \`\${ descriptionId } \${ errorId }\`
										: descriptionId
								}
								onClick={ openFileDialog }
							>
								<Stack
									render={ <span /> }
									direction="row"
									align="center"
									gap="sm"
								>
									<span className={ styles[ 'prompt-icon' ] }>
										<Icon icon={ plus } />
									</span>
									<Text className={ styles.prompt }>
										{ getPrompt( entries.length ) }
									</Text>
								</Stack>
							</Button>
						</Stack>
					) }
				/>
				<DropZone label="Drop to add files" onFilesDrop={ addFiles } />
			</Stack>
			<Fieldset.Description id={ descriptionId }>
				{ \`Drop up to \${ MAX_FILES } PDF, JPEG, or PNG files here, or choose them. Each file can be up to \${ formatFileSize( MAX_FILE_SIZE ) }.\` }
			</Fieldset.Description>
			<FilePickerError id={ errorId } message={ error } />
		</Fieldset.Root>
	);
}
`})))()}var k;function init_file_picker_upload(){return(init_file_picker_upload=e((()=>{k=`import type { RefObject } from 'react';
import { speak } from '@wordpress/a11y';
import { DropZone, FormFileUpload } from '@wordpress/components';
import {
	createRef,
	flushSync,
	useEffect,
	useId,
	useRef,
	useState,
} from '@wordpress/element';
import { plus } from '@wordpress/icons';
import {
	Badge,
	Button,
	Fieldset,
	Icon,
	Progress,
	Stack,
	Text,
} from '@wordpress/ui';
import {
	createId,
	FilePickerError,
	getExtension,
	isolate,
	SelectedFile,
} from './selected-file';
import styles from './file-picker.module.css';

type Upload = {
	id: string;
	file: File;
	status: 'uploading' | 'uploaded' | 'failed';
	progress: number;
	/** The row's remove button, so focus can move to it. */
	removeRef: RefObject< HTMLButtonElement | null >;
};

/**
 * Uploads each chosen file and shows its progress in its row.
 *
 * The upload is simulated. The first attempt to upload a PDF fails, so the
 * "Retry" button can be tried.
 */
export function FilePickerUpload() {
	const [ uploads, setUploads ] = useState< Upload[] >( [] );
	const timers = useRef( new Map< string, number >() );
	const chooseRef = useRef< HTMLButtonElement >( null );
	const announcements = useRef< string[] >( [] );
	const announceTimerRef = useRef< number >( undefined );
	const [ error, setError ] = useState( '' );
	const descriptionId = useId();
	const errorId = useId();

	useEffect( () => {
		const current = timers.current;
		return () => {
			current.forEach( ( timer ) => clearInterval( timer ) );
			clearTimeout( announceTimerRef.current );
		};
	}, [] );

	/*
	 * Uploads added together finish together, and each \`speak()\` call
	 * replaces the previous message. Collect the messages of one moment and
	 * announce them at once, in order, so the latest action is read last.
	 */
	function announce( message: string ) {
		announcements.current.push( message );
		if ( announcements.current.length === 1 ) {
			announceTimerRef.current = window.setTimeout(
				() => speak( announcements.current.splice( 0 ).join( ' ' ) ),
				100
			);
		}
	}

	function update( id: string, changes: Partial< Upload > ) {
		setUploads( ( current ) =>
			current.map( ( upload ) =>
				upload.id === id ? { ...upload, ...changes } : upload
			)
		);
	}

	function stop( id: string ) {
		clearInterval( timers.current.get( id ) );
		timers.current.delete( id );
	}

	function start( id: string, file: File, fails: boolean ) {
		let progress = 0;
		const timer = window.setInterval( () => {
			progress += 20;
			if ( fails && progress >= 60 ) {
				stop( id );
				update( id, { status: 'failed' } );
				announce(
					\`Couldn’t upload \${ file.name }. Select “Retry” to try again.\`
				);
			} else if ( progress >= 100 ) {
				stop( id );
				update( id, { status: 'uploaded', progress } );
				announce( \`\${ file.name } uploaded.\` );
			} else {
				update( id, { progress } );
			}
		}, 400 );
		timers.current.set( id, timer );
	}

	function addFiles( files: File[] ) {
		// \`accept\` only filters the picker, so check dropped files too.
		const isAccepted = ( file: File ) =>
			file.type.startsWith( 'image/' ) ||
			getExtension( file.name ).toLowerCase() === '.pdf';
		const rejected = files.filter( ( file ) => ! isAccepted( file ) );
		setError(
			rejected.length
				? \`Couldn’t add \${ rejected
						.map( ( file ) => isolate( file.name ) )
						.join( ', ' ) }. Choose images or PDF files.\`
				: ''
		);
		const added = files.filter( isAccepted ).map( ( file ) => ( {
			id: createId(),
			file,
			status: 'uploading' as const,
			progress: 0,
			removeRef: createRef< HTMLButtonElement >(),
		} ) );
		setUploads( ( current ) => [ ...current, ...added ] );
		// The first try for a PDF fails, so "Retry" can be tried.
		added.forEach( ( { id, file } ) =>
			start(
				id,
				file,
				getExtension( file.name ).toLowerCase() === '.pdf'
			)
		);
		if ( added.length ) {
			announce(
				added.length === 1
					? \`Uploading \${ added[ 0 ].file.name }.\`
					: \`Uploading \${ added.length } files.\`
			);
		}
	}

	function retry( upload: Upload ) {
		// "Retry" goes away, so move focus to the row's remove button, which
		// now cancels the upload. Render the change first, so the button has
		// its new name when it gets focus.
		flushSync( () =>
			update( upload.id, {
				status: 'uploading',
				progress: 0,
			} )
		);
		start( upload.id, upload.file, false );
		upload.removeRef.current?.focus();
		announce( \`Uploading \${ upload.file.name } again.\` );
	}

	function remove( upload: Upload ) {
		stop( upload.id );
		const index = uploads.indexOf( upload );
		const remaining = uploads.filter( ( item ) => item !== upload );
		// A timer may have updated the list since this render, so filter the
		// latest state. Render the change first, so the button that gets
		// focus already has its new name, such as "Add files".
		flushSync( () =>
			setUploads( ( current ) =>
				current.filter( ( item ) => item.id !== upload.id )
			)
		);
		announce(
			upload.status === 'uploading'
				? \`Upload of \${ upload.file.name } canceled.\`
				: \`\${ upload.file.name } removed.\`
		);
		const next = remaining[ index ] ?? remaining[ index - 1 ];
		( next ? next.removeRef.current : chooseRef.current )?.focus();
	}

	const status = {
		uploading: undefined,
		// A finished upload is the normal state, so it doesn't draw the eye. A
		// failed one needs action, so it does.
		uploaded: 'Uploaded',
		failed: <Badge intent="high">Couldn’t upload</Badge>,
	};

	return (
		<Fieldset.Root
			// The drop target covers the whole field, so a file dropped on the
			// legend or description doesn't open in the browser tab.
			className={ styles[ 'drop-target' ] }
		>
			<Fieldset.Legend>Photos of the damage</Fieldset.Legend>
			<Stack direction="column" gap="sm">
				{ uploads.length > 0 && (
					<Stack
						render={ <ul /> }
						// Safari drops the list role when the markers are hidden.
						role="list"
						direction="column"
						gap="sm"
						className={ styles.list }
					>
						{ uploads.map( ( upload ) => (
							<li key={ upload.id }>
								<SelectedFile
									ref={ upload.removeRef }
									file={ upload.file }
									status={ status[ upload.status ] }
									// A failed row shows only its status, so the
									// failure stands out.
									showDetails={ upload.status !== 'failed' }
									removeLabel={
										upload.status === 'uploading'
											? \`Cancel upload of \${ isolate( upload.file.name ) }\`
											: undefined
									}
									progress={
										upload.status === 'uploading' && (
											<Progress.Root
												className={ styles.progress }
												value={ upload.progress }
												aria-label={ \`Uploading \${ upload.file.name }\` }
											>
												<Progress.Track>
													<Progress.Indicator />
												</Progress.Track>
											</Progress.Root>
										)
									}
									actions={
										upload.status === 'failed' && (
											<Button
												variant="minimal"
												tone="neutral"
												size="small"
												aria-label={ \`Retry uploading \${ upload.file.name }\` }
												onClick={ () =>
													retry( upload )
												}
											>
												Retry
											</Button>
										)
									}
									onRemove={ () => remove( upload ) }
								/>
							</li>
						) ) }
					</Stack>
				) }
				<FormFileUpload
					multiple
					accept="image/*,.pdf"
					onChange={ ( { currentTarget } ) => {
						addFiles( Array.from( currentTarget.files ?? [] ) );
						currentTarget.value = '';
					} }
					render={ ( { openFileDialog } ) => (
						<Stack direction="row" className={ styles.surface }>
							<Button
								ref={ chooseRef }
								variant="unstyled"
								className={ styles.choose }
								aria-describedby={
									error
										? \`\${ descriptionId } \${ errorId }\`
										: descriptionId
								}
								onClick={ openFileDialog }
							>
								<Stack
									render={ <span /> }
									direction="row"
									align="center"
									gap="sm"
								>
									<span className={ styles[ 'prompt-icon' ] }>
										<Icon icon={ plus } />
									</span>
									<Text className={ styles.prompt }>
										{ uploads.length
											? 'Add more files'
											: 'Add files' }
									</Text>
								</Stack>
							</Button>
						</Stack>
					) }
				/>
				<DropZone label="Drop to upload" onFilesDrop={ addFiles } />
			</Stack>
			<Fieldset.Description id={ descriptionId }>
				Drop photos or PDFs here, or choose them. Each file uploads as
				soon as you add it.
			</Fieldset.Description>
			<FilePickerError id={ errorId } message={ error } />
		</Fieldset.Root>
	);
}
`;try{FilePickerUpload.__docgenInfo={description:`Uploads each chosen file and shows its progress in its row.

The upload is simulated. The first attempt to upload a PDF fails, so the
"Retry" button can be tried.`,displayName:`FilePickerUpload`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/file-picker-upload.tsx`,methods:[],props:{},tags:{}}}catch{}})))()}var A;function init_file_picker_panel(){return(init_file_picker_panel=e((()=>{A=`import type { RefObject } from 'react';
import { speak } from '@wordpress/a11y';
import { DropZone, FormFileUpload } from '@wordpress/components';
import {
	createRef,
	flushSync,
	useId,
	useRef,
	useState,
} from '@wordpress/element';
import { upload } from '@wordpress/icons';
import { Button, Card, EmptyState, Stack, Text } from '@wordpress/ui';
import {
	createId,
	FilePickerError,
	getExtension,
	isolate,
	SelectedFile,
} from './selected-file';
import styles from './file-picker.module.css';

const FONT_EXTENSIONS = [ '.ttf', '.otf', '.woff', '.woff2' ];

type Entry = {
	id: string;
	file: File;
	/** The row's remove button, so focus can move to it after a removal. */
	removeRef: RefObject< HTMLButtonElement | null >;
};

export function FilePickerPanel() {
	const [ entries, setEntries ] = useState< Entry[] >( [] );
	const [ error, setError ] = useState( '' );
	const chooseRef = useRef< HTMLButtonElement >( null );
	const descriptionId = useId();
	const errorId = useId();

	function addFiles( files: File[] ) {
		const isFont = ( file: File ) =>
			FONT_EXTENSIONS.includes( getExtension( file.name ).toLowerCase() );
		const fonts = files.filter( isFont );
		const rejected = files.filter( ( file ) => ! isFont( file ) );
		const added = fonts.map( ( file ) => ( {
			id: createId(),
			file,
			removeRef: createRef< HTMLButtonElement >(),
		} ) );
		const chooseHadFocus =
			chooseRef.current ===
			chooseRef.current?.ownerDocument.activeElement;
		// The first font replaces the empty state, and the button in it.
		// Render the list first, so focus can move to the button below it.
		flushSync( () => {
			setEntries( ( current ) => [ ...current, ...added ] );
			setError(
				rejected.length
					? \`Couldn’t add \${ rejected
							.map( ( file ) => isolate( file.name ) )
							.join(
								', '
							) }. Choose .ttf, .otf, .woff, or .woff2 files.\`
					: ''
			);
		} );
		if ( chooseHadFocus ) {
			chooseRef.current?.focus();
		}
		if ( fonts.length ) {
			speak(
				fonts.length === 1
					? \`\${ fonts[ 0 ].name } added.\`
					: \`\${ fonts.length } fonts added.\`
			);
		}
	}

	function removeEntry( entry: Entry ) {
		const index = entries.indexOf( entry );
		const remaining = entries.filter( ( item ) => item !== entry );
		// Removing the last font brings back the empty state, and the button
		// in it. Render it first, so focus can move to that button.
		flushSync( () => setEntries( remaining ) );
		speak( \`\${ entry.file.name } removed.\` );
		const next = remaining[ index ] ?? remaining[ index - 1 ];
		( next ? next.removeRef.current : chooseRef.current )?.focus();
	}

	const chooseButton = (
		<FormFileUpload
			multiple
			accept={ FONT_EXTENSIONS.join( ',' ) }
			onChange={ ( { currentTarget } ) => {
				addFiles( Array.from( currentTarget.files ?? [] ) );
				currentTarget.value = '';
			} }
			render={ ( { openFileDialog } ) => (
				<Button
					ref={ chooseRef }
					variant="outline"
					tone="neutral"
					aria-describedby={
						error
							? \`\${ descriptionId } \${ errorId }\`
							: descriptionId
					}
					onClick={ openFileDialog }
				>
					Choose files…
				</Button>
			) }
		/>
	);

	return (
		<Card.Root className={ styles[ 'drop-target' ] }>
			<Card.Header>
				<Card.Title render={ <h3 /> }>Fonts</Card.Title>
			</Card.Header>
			<Card.Content>
				<Stack direction="column" gap="md">
					{ entries.length > 0 ? (
						<>
							<Stack
								render={ <ul /> }
								// Safari drops the list role when the markers are hidden.
								role="list"
								direction="column"
								gap="sm"
								className={ styles.list }
							>
								{ entries.map( ( entry ) => (
									<li key={ entry.id }>
										<SelectedFile
											ref={ entry.removeRef }
											file={ entry.file }
											onRemove={ () =>
												removeEntry( entry )
											}
										/>
									</li>
								) ) }
							</Stack>
							<Stack
								direction="column"
								align="flex-start"
								gap="sm"
							>
								{ chooseButton }
								<Text
									id={ descriptionId }
									variant="body-sm"
									className={ styles.weak }
								>
									Drop more font files anywhere in this panel.
									Supported formats: .ttf, .otf, .woff, and
									.woff2.
								</Text>
							</Stack>
						</>
					) : (
						// \`EmptyState\` limits its own width, so center it in the
						// panel.
						<Stack direction="column" align="center">
							<EmptyState.Root>
								<EmptyState.Icon icon={ upload } />
								<EmptyState.Title render={ <h4 /> }>
									Upload fonts
								</EmptyState.Title>
								<EmptyState.Description id={ descriptionId }>
									Drop font files anywhere in this panel, or
									choose them. Supported formats: .ttf, .otf,
									.woff, and .woff2.
								</EmptyState.Description>
								<EmptyState.Actions>
									{ chooseButton }
								</EmptyState.Actions>
							</EmptyState.Root>
						</Stack>
					) }
					<FilePickerError id={ errorId } message={ error } />
				</Stack>
				{ /* Its overlay covers the card, the nearest positioned ancestor. */ }
				<DropZone label="Drop to add fonts" onFilesDrop={ addFiles } />
			</Card.Content>
		</Card.Root>
	);
}
`})))()}var j;function init_file_picker_preview(){return(init_file_picker_preview=e((()=>{j=`import { SnackbarList } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { createId } from './selected-file';
import previewStyles from './file-picker-preview.module.css';

/*
 * Helpers for the preview only: a snackbar list and a stand-in for the
 * request that imports a pattern.
 */

/**
 * A local snackbar list, so the preview is self-contained. In a WordPress
 * screen, create the notice with \`core/notices\` and \`type: 'snackbar'\`, and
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
 * screen does before it saves a pattern. Returns \`undefined\` when the file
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
`;try{useSnackbars.__docgenInfo={description:"A local snackbar list, so the preview is self-contained. In a WordPress\nscreen, create the notice with `core/notices` and `type: 'snackbar'`, and\nthe screen's existing snackbar region shows it.",displayName:`useSnackbars`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/file-picker-preview.tsx`,methods:[],props:{},tags:{}}}catch{}try{readPattern.__docgenInfo={description:`Reads a pattern exported as JSON, and checks its fields like the Patterns
screen does before it saves a pattern. Returns \`undefined\` when the file
can't be read or isn't a pattern.`,displayName:`readPattern`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/file-picker-preview.tsx`,methods:[],props:{},tags:{param:`file The chosen file.`}}}catch{}try{savePattern.__docgenInfo={description:`Stands in for the request that saves a pattern.`,displayName:`savePattern`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/file-picker-preview.tsx`,methods:[],props:{title:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/file-picker-preview.tsx`,name:`TypeLiteral`}],description:``,name:`title`,required:!0,tags:{},type:{name:`string`}},content:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/file-picker-preview.tsx`,name:`TypeLiteral`}],description:``,name:`content`,required:!0,tags:{},type:{name:`string`}}},tags:{param:`pattern The pattern to save.`}}}catch{}})))()}var M;function init_file_picker_preview_module(){return(init_file_picker_preview_module=e((()=>{M=`/*
 * Styles for the preview only: where the snackbars sit, and the Media
 * Library stand-in. A WordPress screen has its own for both.
 */

/*
 * The snackbars sit below the example, in the page flow, so a long one never
 * covers the controls. The repeated class outweighs the list's own position.
 */
.snackbars.snackbars {
	position: static;
}

/* A Media Library item: the whole row picks the image. */
.option {
	display: flex;
	box-sizing: border-box;
	inline-size: 100%;
	min-block-size: var(--wpds-dimension-size-lg);
	border:
		var(--wpds-border-width-xs) solid
		var(--wpds-color-stroke-interactive-neutral);
	border-radius: var(--wpds-border-radius-sm);
	background: var(--wpds-color-background-interactive-neutral-weak);

	&:not([data-disabled]):is(:hover, :active, :focus) {
		border-color: var(--wpds-color-stroke-interactive-neutral-active);
		background: var(--wpds-color-background-interactive-neutral-weak-active);
	}
}
`})))()}var N;function init_selected_file(){return(init_selected_file=e((()=>{N=`import { forwardRef, useEffect, useState } from '@wordpress/element';
import { closeSmall, file as fileIcon } from '@wordpress/icons';
import {
	Icon,
	IconButton,
	Stack,
	Text,
	ValidityIndicator,
} from '@wordpress/ui';
import styles from './file-picker.module.css';

let lastId = 0;

/**
 * Returns a key for a new row. The same file can be chosen twice, so the key
 * can't come from the file. Unlike \`crypto.randomUUID()\`, this works on sites
 * served over plain HTTP.
 */
export function createId() {
	lastId += 1;
	return String( lastId );
}

/**
 * Isolates a filename's direction inside a string that is shown, such as an
 * error or a button's label in its tooltip, which can't hold a \`<bdi>\`. On a
 * right-to-left page, \`123 - report.png\` then keeps its order, and its
 * characters don't mix with the rest of the text.
 *
 * @param name The filename.
 */
export function isolate( name: string ) {
	return \`\\u2068\${ name }\\u2069\`;
}

const KB_IN_BYTES = 1024;
const MB_IN_BYTES = 1024 * KB_IN_BYTES;

/**
 * Formats a size in bytes, such as "812 KB" or "1.4 MB". Like WordPress's
 * \`size_format()\`, a kilobyte is 1,024 bytes.
 *
 * @param bytes The size of the file.
 */
export function formatFileSize( bytes: number ) {
	let [ value, unit ] = [ bytes, 'B' ];
	if ( bytes >= MB_IN_BYTES ) {
		[ value, unit ] = [ bytes / MB_IN_BYTES, 'MB' ];
	} else if ( bytes >= KB_IN_BYTES ) {
		[ value, unit ] = [ bytes / KB_IN_BYTES, 'KB' ];
	}
	return \`\${ value.toLocaleString( undefined, {
		maximumFractionDigits: 1,
	} ) } \${ unit }\`;
}

/**
 * Returns the extension of a filename, including the dot, or an empty string.
 *
 * @param name The filename.
 */
export function getExtension( name: string ) {
	const index = name.lastIndexOf( '.' );
	return index > 0 ? name.slice( index ) : '';
}

/**
 * Shows a thumbnail for an image, or a file icon for any other file. The
 * preview URL is revoked when the file changes.
 *
 * A browser can leave a file's type empty when it can't tell what the file
 * is, so a file without a type also gets a preview. If it isn't an image,
 * the preview fails and the file icon shows.
 */
function FileThumbnail( { file }: { file: File } ) {
	const [ previewUrl, setPreviewUrl ] = useState< string >();

	useEffect( () => {
		if ( file.type && ! file.type.startsWith( 'image/' ) ) {
			setPreviewUrl( undefined );
			return;
		}
		const objectUrl = URL.createObjectURL( file );
		setPreviewUrl( objectUrl );
		return () => URL.revokeObjectURL( objectUrl );
	}, [ file ] );

	return (
		<span className={ styles.thumbnail }>
			{ previewUrl ? (
				<img
					src={ previewUrl }
					alt=""
					// Some images, such as HEIC photos, can't be shown in
					// every browser. Show the file icon for them.
					onError={ () => setPreviewUrl( undefined ) }
				/>
			) : (
				<Icon icon={ fileIcon } />
			) }
		</span>
	);
}

/**
 * Shows the file type and size, such as "PNG · 812 KB". The filename can be
 * long, so the type also tells \`report.pdf\` from \`report.png\` at a glance.
 */
function FileDetails( {
	file,
	status,
}: {
	file: File;
	/** Text after the type and size, such as "Uploaded". */
	status?: React.ReactNode;
} ) {
	return (
		<Text variant="body-sm" className={ styles.weak }>
			{ getExtension( file.name ).slice( 1 ).toUpperCase() || 'File' }
			<span aria-hidden="true"> ·</span> { formatFileSize( file.size ) }
			{ status && (
				<>
					<span aria-hidden="true"> ·</span> { status }
				</>
			) }
		</Text>
	);
}

/**
 * Shows a thumbnail or a file icon, the filename, and the file type and size
 * below the name. A long name wraps, so it is never cut.
 *
 * It renders only phrasing content, so it can be the content of a button.
 */
export function FileSummary( { file }: { file: File } ) {
	return (
		<Stack
			render={ <span /> }
			direction="row"
			align="flex-start"
			gap="md"
			className={ styles.summary }
		>
			<FileThumbnail file={ file } />
			<span className={ styles.text }>
				<Text className={ styles.name }>
					<bdi>{ file.name }</bdi>
				</Text>
				<span className={ styles.trailing }>
					<FileDetails file={ file } />
				</span>
			</span>
		</Stack>
	);
}

/**
 * A chosen file with a visible remove button.
 *
 * The forwarded ref points to the remove button, so the caller can move focus
 * to another row after a removal.
 */
export const SelectedFile = forwardRef<
	HTMLButtonElement,
	{
		file: File;
		onRemove: () => void;
		/** The remove button's label. Defaults to "Remove" and the filename. */
		removeLabel?: string;
		/** Text after the type and size, such as "Uploaded". */
		status?: React.ReactNode;
		/**
		 * Whether to show the type and size. Without them, only the status
		 * shows, and it can be a \`Badge\`. Defaults to \`true\`.
		 */
		showDetails?: boolean;
		/**
		 * A progress bar for a file that's still on its way. It takes the place
		 * of the type and size, and the name is weaker until it's gone.
		 */
		progress?: React.ReactNode;
		/** Buttons after the status, such as "Retry", on the same line. */
		actions?: React.ReactNode;
		/** Whether the remove button is disabled. */
		disabled?: boolean;
	}
>( function UnforwardedSelectedFile(
	{
		file,
		onRemove,
		removeLabel,
		status,
		showDetails = true,
		progress,
		actions,
		disabled,
	},
	ref
) {
	return (
		<Stack
			direction="row"
			align="flex-start"
			gap="md"
			className={ \`\${ styles.surface } \${ styles.row }\` }
		>
			<FileThumbnail file={ file } />
			<div className={ styles.text }>
				<Text
					className={ \`\${ styles.name } \${
						progress ? styles.weak : ''
					}\` }
				>
					<bdi>{ file.name }</bdi>
				</Text>
				<div className={ styles.trailing }>
					{ progress }
					{ ! progress && showDetails && (
						<FileDetails file={ file } status={ status } />
					) }
					{ ! progress && ! showDetails && status }
					{ actions }
				</div>
			</div>
			<IconButton
				ref={ ref }
				className={ styles.remove }
				icon={ closeSmall }
				label={ removeLabel ?? \`Remove \${ isolate( file.name ) }\` }
				variant="minimal"
				tone="neutral"
				size="small"
				disabled={ disabled }
				onClick={ onRemove }
			/>
		</Stack>
	);
} );

/**
 * Says why a file was rejected. The live region stays mounted, so a new
 * message is announced. Give the control \`aria-describedby\` with the same
 * \`id\` while there is a message.
 */
export function FilePickerError( {
	id,
	message,
}: {
	id: string;
	message: string;
} ) {
	return (
		<div aria-live="polite" className={ styles.error }>
			{ message && (
				<ValidityIndicator
					id={ id }
					type="invalid"
					message={ message }
				/>
			) }
		</div>
	);
}
`;try{createId.__docgenInfo={description:`Returns a key for a new row. The same file can be chosen twice, so the key
can't come from the file. Unlike \`crypto.randomUUID()\`, this works on sites
served over plain HTTP.`,displayName:`createId`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/selected-file.tsx`,methods:[],props:{},tags:{}}}catch{}try{isolate.__docgenInfo={description:"Isolates a filename's direction inside a string that is shown, such as an\nerror or a button's label in its tooltip, which can't hold a `<bdi>`. On a\nright-to-left page, `123 - report.png` then keeps its order, and its\ncharacters don't mix with the rest of the text.",displayName:`isolate`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/selected-file.tsx`,methods:[],props:{},tags:{param:`name The filename.`}}}catch{}try{formatFileSize.__docgenInfo={description:`Formats a size in bytes, such as "812 KB" or "1.4 MB". Like WordPress's
\`size_format()\`, a kilobyte is 1,024 bytes.`,displayName:`formatFileSize`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/selected-file.tsx`,methods:[],props:{},tags:{param:`bytes The size of the file.`}}}catch{}try{getExtension.__docgenInfo={description:`Returns the extension of a filename, including the dot, or an empty string.`,displayName:`getExtension`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/selected-file.tsx`,methods:[],props:{},tags:{param:`name The filename.`}}}catch{}try{FileSummary.__docgenInfo={description:`Shows a thumbnail or a file icon, the filename, and the file type and size
below the name. A long name wraps, so it is never cut.

It renders only phrasing content, so it can be the content of a button.`,displayName:`FileSummary`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/selected-file.tsx`,methods:[],props:{file:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:``,name:`file`,required:!0,tags:{},type:{name:`File`}}},tags:{}}}catch{}try{FilePickerError.__docgenInfo={description:"Says why a file was rejected. The live region stays mounted, so a new\nmessage is announced. Give the control `aria-describedby` with the same\n`id` while there is a message.",displayName:`FilePickerError`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/selected-file.tsx`,methods:[],props:{id:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:``,name:`id`,required:!0,tags:{},type:{name:`string`}},message:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:``,name:`message`,required:!0,tags:{},type:{name:`string`}}},tags:{}}}catch{}try{SelectedFile.__docgenInfo={description:`A chosen file with a visible remove button.

The forwarded ref points to the remove button, so the caller can move focus
to another row after a removal.`,displayName:`SelectedFile`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/patterns/selected-file.tsx`,methods:[],props:{file:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:``,name:`file`,required:!0,tags:{},type:{name:`File`}},onRemove:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:``,name:`onRemove`,required:!0,tags:{},type:{name:`() => void`}},removeLabel:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:`The remove button's label. Defaults to "Remove" and the filename.`,name:`removeLabel`,required:!1,tags:{},type:{name:`string`}},status:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:`Text after the type and size, such as "Uploaded".`,name:`status`,required:!1,tags:{},type:{name:`ReactNode`}},showDetails:{defaultValue:{value:`true`},declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:"Whether to show the type and size. Without them, only the status\nshows, and it can be a `Badge`. Defaults to `true`.",name:`showDetails`,required:!1,tags:{},type:{name:`boolean`}},progress:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:`A progress bar for a file that's still on its way. It takes the place
of the type and size, and the name is weaker until it's gone.`,name:`progress`,required:!1,tags:{},type:{name:`ReactNode`}},actions:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:`Buttons after the status, such as "Retry", on the same line.`,name:`actions`,required:!1,tags:{},type:{name:`ReactNode`}},disabled:{defaultValue:null,declarations:[{fileName:`storybook/stories/design-system/patterns/selected-file.tsx`,name:`TypeLiteral`}],description:`Whether the remove button is disabled.`,name:`disabled`,required:!1,tags:{},type:{name:`boolean`}}},tags:{}}}catch{}})))()}var P;function init_file_picker_module(){return(init_file_picker_module=e((()=>{P=`/*
 * The drop area and the selected-file rows share one shape. An empty drop
 * area is the height of an input. A chosen file is taller, with a larger
 * thumbnail and its type and size below its name, so the change reads as
 * intentional.
 *
 * The drop area is a control, so it uses the same neutral interactive colors
 * as an outline \`Button\`, with a dashed border where a file can go.
 */
.surface {
	position: relative;
	box-sizing: border-box;
	min-block-size: var(--wpds-dimension-size-lg);
	min-inline-size: 0;
	border:
		var(--wpds-border-width-xs) dashed
		var(--wpds-color-stroke-interactive-neutral);
	border-radius: var(--wpds-border-radius-sm);
	background: var(--wpds-color-background-interactive-neutral-weak);
	color: var(--wpds-color-foreground-interactive-neutral);
}

/*
 * A row shows a file that is already chosen. It isn't a control itself, so it
 * uses surface colors and a solid border. Its padding matches a picker
 * button that shows a chosen file, so a row and a drop area line up.
 */
.row {
	border-style: solid;
	border-color: var(--wpds-color-stroke-surface-neutral);
	background: var(--wpds-color-background-surface-neutral-strong);
	color: var(--wpds-color-foreground-content-neutral);
	padding-block: var(--file-row-padding);
	padding-inline-start: var(--file-row-padding);
}

/*
 * The padding of a picker button that prompts for a file, and of a chosen
 * file. A picker button also declares them, so it keeps its padding outside
 * a drop area.
 */
.surface,
.choose {
	--file-picker-padding-block: calc(var(--wpds-dimension-padding-sm) - var(--wpds-border-width-xs));
	--file-row-padding: calc(var(--wpds-dimension-padding-md) - var(--wpds-border-width-xs));
}

/* The picker button fills the drop area, apart from the space the remove button takes. */
.choose {
	flex: 1;
	min-inline-size: 0;
	padding-block: var(--file-picker-padding-block);
	padding-inline: var(--wpds-dimension-padding-sm);
	color: inherit;
	text-align: start;

	&:not([data-disabled]) {
		cursor: var(--wpds-cursor-control);
	}

	&[data-disabled] {
		color: var(--wpds-color-foreground-interactive-neutral-disabled);

		@media (forced-colors: active) {
			color: GrayText;
		}
	}
}

/* A picker button that shows a chosen file has the same padding as a row. */
.choose:has(> .summary) {
	padding-block: var(--file-row-padding);
	padding-inline-start: var(--file-row-padding);
}

/*
 * The picker button can't wrap the remove button, so the drop area draws the
 * button's focus ring. It then spans the whole row, like the hover background.
 * \`Button\` shows its ring on any focus that isn't a press, so this does too.
 */
.surface > .choose:focus {
	outline: none;
}

.surface:has(> .choose:focus:not(:active)) {
	outline:
		var(--wpds-border-width-focus) solid
		var(--wpds-color-stroke-focus);
	outline-offset: var(--wpds-border-width-focus);
}

/* The picker button fills the drop area's height, so all of it is clickable. */
.surface > .choose {
	align-self: stretch;
}

/*
 * Leave room for the remove button at the end of a drop area or row, with the
 * same spacing as a button in an input's suffix.
 */
.surface:has(> .remove),
.row {
	padding-inline-end: calc(var(--wpds-dimension-padding-md) - var(--wpds-dimension-padding-xs));
}

/*
 * Center the remove button on the first line of the name, as the actions in a
 * DataViews table are. The name uses the \`body-md\` line height.
 */
.row > .remove {
	margin-block-start: calc((var(--wpds-typography-line-height-sm) - var(--wpds-dimension-size-sm)) / 2);
}

/* In a drop area, the picker button holds the padding, so add it here. */
.surface:has(> .choose) > .remove {
	margin-block-start: calc(var(--file-row-padding) + (var(--wpds-typography-line-height-sm) - var(--wpds-dimension-size-sm)) / 2);
}

/*
 * The picker button's states, as on an outline \`Button\`: hovered, pressed,
 * and focused use the \`-active\` colors.
 */
.surface:has(> .choose:not([data-disabled]):is(:hover, :active, :focus)) {
	border-color: var(--wpds-color-stroke-interactive-neutral-active);
	background: var(--wpds-color-background-interactive-neutral-weak-active);
}

.choose:not([data-disabled]):is(:hover, :active, :focus) {
	color: var(--wpds-color-foreground-interactive-neutral-active);
}

/*
 * \`Button\` stays focusable when disabled, so the browser doesn't gray it out
 * in forced-colors mode. Do it here, as \`Button\` does.
 */
.surface:has(> .choose[data-disabled]) {
	border-color: var(--wpds-color-stroke-interactive-neutral-disabled);
	background: var(--wpds-color-background-interactive-neutral-weak-disabled);

	@media (forced-colors: active) {
		border-color: GrayText;
	}
}

/* A box for the add icon in a picker button that prompts for a file. */
.prompt-icon {
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
	inline-size: var(--wpds-dimension-size-sm);
	block-size: var(--wpds-dimension-size-sm);
}

/*
 * The thumbnail of a chosen file, as tall as the name and the type and size
 * below it. A file that isn't an image shows its icon on a weak background.
 */
.thumbnail {
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
	inline-size: var(--wpds-dimension-size-lg);
	block-size: var(--wpds-dimension-size-lg);
	overflow: hidden;
	/* One step smaller than the row's radius, so it nests inside it. */
	border-radius: var(--wpds-border-radius-xs);
	background: var(--wpds-color-background-surface-neutral-weak);

	& img {
		inline-size: 100%;
		block-size: 100%;
		object-fit: cover;
	}
}

/*
 * A hairline inside an image's edge, so a light image stays visible on a
 * light row. It matches the media thumbnails in DataViews.
 */
.thumbnail:has(img) {
	position: relative;

	&::after {
		content: "";
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 var(--wpds-border-width-xs) rgba(0, 0, 0, 0.1);
	}
}

.summary {
	flex: 1;
	min-inline-size: 0;
}

/*
 * The filename, and what follows it on the line below, such as the type and
 * size. With a one-line name, both lines are as tall as the thumbnail. Every
 * row has this layout, whatever the length of its name.
 */
.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--wpds-dimension-gap-xs);
	min-inline-size: 0;
	/*
	 * Nothing here is cut, so everyone can read all of it, also on a touch
	 * screen, where a tooltip isn't available. A filename often has no
	 * spaces, so let it, and the type taken from it, break anywhere.
	 */
	overflow-wrap: anywhere;
}

/*
 * What follows the name: the type and size, a progress bar, or a status and
 * its buttons. It keeps the height of a line of text while a progress bar
 * takes its place.
 */
.trailing {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--wpds-dimension-gap-xs) var(--wpds-dimension-gap-sm);
	min-block-size: var(--wpds-typography-line-height-xs);
}

/*
 * Text in a picker button is emphasized, as on other buttons. A filename in a
 * row isn't interactive, so it stays regular.
 */
.choose .name,
.prompt {
	font-weight: var(--wpds-typography-font-weight-emphasis);
}

.weak {
	color: var(--wpds-color-foreground-content-neutral-weak);
}

/* Inside a picker button, weaker text follows the button's own colors. */
.choose .weak {
	color: var(--wpds-color-foreground-interactive-neutral-weak);
}

.choose:not([data-disabled]):is(:hover, :active, :focus) .weak {
	color: var(--wpds-color-foreground-interactive-neutral-weak-active);
}

.choose[data-disabled] .weak {
	color: var(--wpds-color-foreground-interactive-neutral-weak-disabled);
}

/*
 * While a file uploads, a progress bar takes the place of its type and size,
 * across the width of the name.
 */
.progress {
	flex: 1;
	/*
	 * The bar is 1.5px tall. Centered at that height, it would start on a
	 * fraction of a pixel, and look thicker in some rows than in others. A
	 * whole-pixel box keeps every bar on the pixel grid.
	 */
	block-size: 2px;
}

.list {
	margin: 0;
	padding: 0;
	list-style: none;
}

/*
 * An error names the file, and a filename can be one long word, so let it
 * break anywhere instead of making the page scroll sideways.
 */
.error {
	overflow-wrap: anywhere;
}

/* The \`DropZone\` overlay covers the nearest positioned ancestor. */
.drop-target {
	position: relative;
}

/* A menu trigger that reads like a select, as in the source menu design. */
.select {
	inline-size: 100%;
	justify-content: space-between;
}
`})))()}function _createMdxContent(e){let n={a:`a`,code:`code`,h1:`h1`,h2:`h2`,li:`li`,p:`p`,strong:`strong`,ul:`ul`,...s(),...e.components};return(0,F.jsxs)(F.Fragment,{children:[(0,F.jsx)(a,{title:`Design System/Patterns/Selecting Local Files`,tags:[`manifest`]}),`
`,(0,F.jsx)(n.h1,{id:`selecting-local-files`,children:`Selecting Local Files`}),`
`,(0,F.jsxs)(n.p,{children:[`Let people choose files from their device with a drop area, a button, or a menu, and show what they chose. Use `,(0,F.jsx)(n.code,{children:`FormFileUpload`}),` from `,(0,F.jsx)(n.code,{children:`@wordpress/components`}),` to open the native file picker. Its `,(0,F.jsx)(n.code,{children:`render`}),` prop receives `,(0,F.jsx)(n.code,{children:`openFileDialog`}),`, so any control can open the picker, while the file input stays hidden. It also handles browser quirks, such as `,(0,F.jsx)(n.code,{children:`accept="audio/*"`}),` on iOS.`]}),`
`,(0,F.jsx)(r,{children:`
| Pattern | Use it when |
| --- | --- |
| [Drop area](#drop-area) | A form field takes one file, such as a cover image. |
| [Drop area for several files](#drop-area-for-several-files) | A form field collects a list of files, such as receipts and photos. |
| [Upload status](#upload-status) | Each file uploads as soon as it's added. |
| [Panel drop target](#panel-drop-target) | A whole panel or dialog accepts files, such as the Font Library. |
| [Import on choose](#import-on-choose) | The file is used as soon as it's chosen, such as when importing a pattern. |
| [Choose, then submit](#choose-then-submit) | A form uses the file when it's submitted. |
| [Media sources](#media-sources) | People can pick from the Media Library or upload from their device. |
`}),`
`,(0,F.jsx)(n.h2,{id:`drop-area`,children:`Drop area`}),`
`,(0,F.jsxs)(n.p,{children:[`Lay the field out like other form fields: the label, then the drop area, then the description. The drop area is the dashed box. A picker button, a `,(0,F.jsx)(n.code,{children:`Button`}),` with `,(0,F.jsx)(n.code,{children:`variant="unstyled"`}),`, fills it, apart from the remove button's column once a file is chosen, so a click, Enter, or Space opens the picker. Dropping a file is an extra way to choose one, not the only way.`]}),`
`,(0,F.jsx)(i,{of:h,source:{code:D,language:`tsx`,type:`code`}}),`
`,(0,F.jsxs)(n.ul,{children:[`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Let the whole field accept a drop.`}),` Place `,(0,F.jsx)(n.code,{children:`DropZone`}),` inside the `,(0,F.jsx)(n.code,{children:`Fieldset`}),`. Its overlay covers the nearest positioned ancestor, so the fieldset needs `,(0,F.jsx)(n.code,{children:`position: relative`}),`. The overlay then has room for its icon and label, which don't fit in a field the height of an input, and a file dropped on the legend or description doesn't open in the browser tab.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Send chosen and dropped files through one handler.`}),` Both paths then follow the same rules. `,(0,F.jsx)(n.code,{children:`accept`}),` only filters the picker, and people can still choose or drop any file, so check every file in the handler.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Keep the last valid file when a new one is rejected.`}),` Show the error below the description, in a live region, and link it to the button with `,(0,F.jsx)(n.code,{children:`aria-describedby`}),`. Keep the error until the next file is chosen. Removing the chosen file clears the field, error included.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Show what was chosen.`}),` The picker button shows a thumbnail, the filename, and the file type and size. Other files show a file icon in place of the thumbnail.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Say that dropping works.`}),` The picker button names the action, such as "Add an image", and the description says a file can be dropped there. A dashed border alone doesn't tell people that.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Put the remove button beside the picker button, inside the drop area.`}),` A button can't contain another button. Name it after the file, such as "Remove cover.png", and move focus back to the picker button after a removal. Removing a file only clears the selection. It doesn't delete a file that was already uploaded.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Name the picker button after its action.`}),` When it shows a file, put a visually hidden "Replace" before the file, so its accessible name is "Replace cover.png PNG 812 KB". An `,(0,F.jsx)(n.code,{children:`aria-label`}),` would hide the type and size from assistive technology.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Mark the field the way the rest of the form does.`}),` Add "(Required)" to required fields, or "(Optional)" when the form marks optional fields instead, in the legend's own style.`]}),`
`]}),`
`,(0,F.jsxs)(n.p,{children:[`A `,(0,F.jsx)(n.code,{children:`Fieldset`}),` groups the drop area and the remove button under one legend. `,(0,F.jsx)(n.code,{children:`Fieldset.Root`}),` links `,(0,F.jsx)(n.code,{children:`Fieldset.Description`}),` to the group, but the picker button is the control, and the description holds its requirements. Give the description an `,(0,F.jsx)(n.code,{children:`id`}),`, and list it in the button's `,(0,F.jsx)(n.code,{children:`aria-describedby`}),`, before the error's `,(0,F.jsx)(n.code,{children:`id`}),`. A disabled fieldset disables the buttons and the hidden input natively, but each `,(0,F.jsx)(n.code,{children:`Button`}),` also needs its own `,(0,F.jsx)(n.code,{children:`disabled`}),` prop to look disabled. Remove the `,(0,F.jsx)(n.code,{children:`DropZone`}),` and stop a dropped file from opening in the browser tab.`]}),`
`,(0,F.jsx)(i,{of:m,sourceState:`none`}),`
`,(0,F.jsx)(n.h2,{id:`drop-area-for-several-files`,children:`Drop area for several files`}),`
`,(0,F.jsxs)(n.p,{children:[`Set `,(0,F.jsx)(n.code,{children:`multiple`}),` on `,(0,F.jsx)(n.code,{children:`FormFileUpload`}),` and show each file in its own row, above the drop area. The drop target covers the whole field, so a large area accepts files, and a file dropped on the legend doesn't open in the browser tab.`]}),`
`,(0,F.jsx)(i,{of:x,source:{code:O,language:`tsx`,type:`code`}}),`
`,(0,F.jsxs)(n.ul,{children:[`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Keep the remove button visible in every row.`}),` Don't show it only on hover. Each name includes the filename, so a list of "Remove" buttons can usually be told apart.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Move focus after a removal.`}),` Focus the next row's remove button, the previous one when the last row was removed, or the picker button when the list is empty.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Add the valid files and list the rejected ones.`}),` One wrong file shouldn't block the others. Say why each file was rejected: its type, its size, or the limit on the number of files. Keep the message while people remove files to make room.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`State the limits up front.`}),` Put the number of files and the size limit in the description. When the field is full, disable the button and say so in its label, such as "5 of 5 files added". An otherwise valid file dropped on a full field gets the limit message.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Show the whole filename.`}),` Don't cut a long name with an ellipsis. A tooltip can't bring the rest back on a touch screen, and two files with the same start then look the same. Let the name wrap, and let it break inside a word, because filenames often have no spaces. A long name makes only its own row taller.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Keep a filename in its own direction.`}),` Wrap it in `,(0,F.jsx)(n.code,{children:`<bdi>`}),`, so a name such as `,(0,F.jsx)(n.code,{children:`123 - report.png`}),` keeps its order on a right-to-left page. In a string that is shown, such as an error or a button's label, which `,(0,F.jsx)(n.code,{children:`IconButton`}),` also shows in its tooltip, wrap it with `,(0,F.jsx)(n.code,{children:`isolate()`}),`. A `,(0,F.jsx)(n.code,{children:`speak()`}),` message isn't shown, so it doesn't need it.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Show the file type below the name.`}),` The type and size sit on their own line, so people can tell `,(0,F.jsx)(n.code,{children:`report.pdf`}),` from `,(0,F.jsx)(n.code,{children:`report.png`}),` at a glance. Every row has the same layout, whatever the length of its name, and the thumbnail and the remove button line up with the first line of the name.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Give each row its own key.`}),` The same file can be chosen twice, so don't derive the key from the filename.`]}),`
`]}),`
`,(0,F.jsx)(n.h2,{id:`upload-status`,children:`Upload status`}),`
`,(0,F.jsxs)(n.p,{children:[`When each file uploads as soon as it's added, show the upload's status in its row. While a file uploads, a short `,(0,F.jsx)(n.code,{children:`Progress`}),` bar takes the place of its type and size, and its name is weaker. When it finishes, the type and size come back, followed by "Uploaded" in plain text: a finished upload is the normal state, so it doesn't need to draw the eye. When it fails, the row shows only a `,(0,F.jsx)(n.code,{children:`Badge`}),` with `,(0,F.jsx)(n.code,{children:`intent="high"`}),` that says "Couldn't upload", and a "Retry" button, so the failure stands out.`]}),`
`,(0,F.jsx)(i,{of:C,source:{code:k,language:`tsx`,type:`code`}}),`
`,(0,F.jsx)(n.p,{children:`The upload here is simulated, and the first try for each PDF fails, so you can try "Retry".`}),`
`,(0,F.jsxs)(n.ul,{children:[`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Keep each row's actions visible.`}),` While a file uploads, its remove button cancels the upload, so its name says so: "Cancel upload of photo.jpg".`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Keep focus in the row after "Retry".`}),` The button goes away when the upload restarts, so move focus to the row's remove button.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Announce the result, not the progress.`}),` Call `,(0,F.jsx)(n.code,{children:`speak()`}),` when a file finishes or fails. The `,(0,F.jsx)(n.code,{children:`Progress`}),` bar exposes its value to assistive technology, so don't announce each step. Each `,(0,F.jsx)(n.code,{children:`speak()`}),` call replaces the previous message, so combine results that arrive together into one announcement.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Say the status in words.`}),` "Couldn't upload" is a `,(0,F.jsx)(n.code,{children:`Badge`}),` with the error colors, and "Uploaded" is plain text. The words carry the meaning without the color.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Keep "Uploaded" in the row.`}),` The progress bar going away is easy to miss, and the announcement is spoken once. The word still says the file is done to someone who comes back later, and it tells an uploaded file from one that is only chosen.`]}),`
`]}),`
`,(0,F.jsx)(n.h2,{id:`panel-drop-target`,children:`Panel drop target`}),`
`,(0,F.jsxs)(n.p,{children:[`When a whole panel or dialog accepts files, put the `,(0,F.jsx)(n.code,{children:`DropZone`}),` in the panel's container, so a file dropped anywhere in it is added. The Font Library and the media dialog work this way. An `,(0,F.jsx)(n.code,{children:`EmptyState`}),` explains what to drop, and the button in its actions opens the picker. When files arrive, list them, with the button below the list and the supported formats below it. In both states, link the text with the formats to the button with `,(0,F.jsx)(n.code,{children:`aria-describedby`}),`.`]}),`
`,(0,F.jsx)(i,{of:u,source:{code:A,language:`tsx`,type:`code`}}),`
`,(0,F.jsxs)(n.ul,{children:[`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Keep focus on the button when it moves.`}),` The first file replaces the empty state, and the button in it, and removing the last file brings it back. Focus the new button when the old one had focus. Otherwise focus falls back to the page.`]}),`
`]}),`
`,(0,F.jsx)(n.h2,{id:`import-on-choose`,children:`Import on choose`}),`
`,(0,F.jsxs)(n.p,{children:[`When choosing a file is the whole task, start the work as soon as the picker closes, as "Import pattern from JSON" on the Patterns screen does. In this example, the button shows its `,(0,F.jsx)(n.code,{children:`loading`}),` state until the import finishes.`]}),`
`,(0,F.jsx)(i,{of:_,source:{code:T,language:`tsx`,type:`code`}}),`
`,(0,F.jsxs)(n.p,{children:[`A snackbar confirms the import, as on the Patterns screen. An error stays below the button until the next try, because a snackbar can disappear before people read it. Check the file's size before reading it: `,(0,F.jsx)(n.code,{children:`file.text()`}),` loads the whole file, so a large file chosen by mistake can stall the page. Pick a limit that fits the file, such as 1 MB for a pattern, and state it below the button, linked with `,(0,F.jsx)(n.code,{children:`aria-describedby`}),`.`]}),`
`,(0,F.jsx)(n.p,{children:`Tell a problem with the file from a failed request. A file that can't be read, or isn't a pattern, needs another file, so the error asks for one. Choosing a file again also fixes a file that couldn't be read. A failed request needs only another try, so the error says how: here, choosing the file again retries. In "Choose, then submit", the file stays chosen, and "Import" retries.`}),`
`,(0,F.jsx)(n.p,{children:`The preview keeps its own snackbar list, and a stand-in for the request that saves the pattern. A WordPress screen uses its existing snackbar region and its real request.`}),`
`,(0,F.jsx)(t,{code:j,language:`tsx`}),`
`,(0,F.jsx)(t,{code:M,language:`css`}),`
`,(0,F.jsx)(n.h2,{id:`choose-then-submit`,children:`Choose, then submit`}),`
`,(0,F.jsxs)(n.p,{children:[`When people should check their choice before the work starts, or the file is one part of a larger form, keep the chosen `,(0,F.jsx)(n.code,{children:`File`}),` in state and pass it to the submit handler. The import form on the Manage Patterns screen works this way. Show it below the button with the same row as a list of several files.`]}),`
`,(0,F.jsx)(i,{of:f,source:{code:w,language:`tsx`,type:`code`}}),`
`,(0,F.jsxs)(n.ul,{children:[`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`End the label with an ellipsis.`}),` The button opens another interface. A drop area's prompt, such as "Add an image", follows the field design and has none.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Clear the input after reading the file.`}),` Then choosing the same file again fires another change. When the picker closes without a selection, keep the previous file.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Check the file type.`}),` `,(0,F.jsx)(n.code,{children:`accept`}),` only filters the picker, so people can still choose a PDF here. When a new file is rejected, keep the previous one. The row still shows it, so "Import" uses the file people can see.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Check required files on submit.`}),` Keep the submit button enabled. If no file is chosen, or the chosen file can't be used, show the error and move focus to "Choose file…". When the check finishes after a request, move focus only if it's still where people left it. The hidden input can't show the browser's own message, because it can't receive focus.`]}),`
`]}),`
`,(0,F.jsx)(n.h2,{id:`media-sources`,children:`Media sources`}),`
`,(0,F.jsxs)(n.p,{children:[`When people can pick an image from the Media Library or upload one, offer both in a menu. Wrap the whole menu in `,(0,F.jsx)(n.code,{children:`FormFileUpload`}),`, not only the "Upload…" item. The menu closes when an item is activated and unmounts its content, so an input inside the item would be gone before the selection arrives.`]}),`
`,(0,F.jsx)(i,{of:y,source:{code:E,language:`tsx`,type:`code`}}),`
`,(0,F.jsxs)(n.p,{children:[`In this preview, a dialog with three sample images stands in for the Media Library. In the editor, use `,(0,F.jsx)(n.a,{href:`https://github.com/WordPress/gutenberg/blob/trunk/packages/block-editor/src/components/media-upload/README.md`,rel:`nofollow`,children:(0,F.jsx)(n.code,{children:`MediaUpload`})}),` inside `,(0,F.jsx)(n.code,{children:`MediaUploadCheck`}),`, with `,(0,F.jsx)(n.code,{children:`allowedTypes={ [ 'image' ] }`}),`. Keep it outside the menu, like `,(0,F.jsx)(n.code,{children:`FormFileUpload`}),`, and call `,(0,F.jsx)(n.code,{children:`open`}),` from its `,(0,F.jsx)(n.code,{children:`render`}),` prop in the menu item, because it closes the library when it unmounts. Its `,(0,F.jsx)(n.code,{children:`onSelect`}),` receives an attachment, not a `,(0,F.jsx)(n.code,{children:`File`}),`, so keep whichever one people chose.`]}),`
`,(0,F.jsxs)(n.ul,{children:[`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Keep the remove button in the row.`}),` Don't hide it as a "Reset" item in the menu, where people can't see it.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Return focus to the trigger.`}),` The menu item that opened the dialog is gone when the dialog closes, so pass the trigger to the dialog's `,(0,F.jsx)(n.code,{children:`finalFocus`}),`.`]}),`
`]}),`
`,(0,F.jsx)(n.h2,{id:`shared-parts`,children:`Shared parts`}),`
`,(0,F.jsxs)(n.p,{children:[`The examples share the parts that show a chosen file. `,(0,F.jsx)(n.code,{children:`FileSummary`}),` renders only phrasing content, so it can be the content of a button. `,(0,F.jsx)(n.code,{children:`SelectedFile`}),` is a row with a remove button, and it can also show a status, a progress bar, and other actions. `,(0,F.jsx)(n.code,{children:`FilePickerError`}),` says why a file was rejected, in a live region that stays mounted.`]}),`
`,(0,F.jsx)(t,{code:N,language:`tsx`}),`
`,(0,F.jsxs)(n.p,{children:[`The drop area is a control, so it uses the same neutral interactive tokens as an outline `,(0,F.jsx)(n.code,{children:`Button`}),`, with a dashed border where a file can go. The rows show files that are already chosen, so they use surface tokens.`]}),`
`,(0,F.jsx)(t,{code:P,language:`css`}),`
`,(0,F.jsx)(n.h2,{id:`checklist`,children:`Checklist`}),`
`,(0,F.jsxs)(n.ul,{children:[`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Keep a click target.`}),` Dropping files never replaces a button that people can reach with a keyboard or a single tap.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Check every file.`}),` Check each file against the field's rules in the handler, for files from the picker and from a drop: its type, and any limit on size or on the number of files. These checks give quick feedback, and the server still checks every file it receives.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Clear the input after reading it.`}),` Otherwise choosing the same file again does nothing.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Announce changes.`}),` Use `,(0,F.jsx)(n.code,{children:`speak()`}),` when a file is added, removed, uploaded, or fails, and put errors in a live region beside the field. `,(0,F.jsx)(n.code,{children:`speak()`}),` removes text that looks like an HTML tag, so a filename such as `,(0,F.jsx)(n.code,{children:`report <draft>.pdf`}),` is announced without `,(0,F.jsx)(n.code,{children:`<draft>`}),`. The row still shows the whole name.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsx)(n.strong,{children:`Render the change, then move focus.`}),` Wrap the state updates in `,(0,F.jsx)(n.code,{children:`flushSync()`}),`, then call `,(0,F.jsx)(n.code,{children:`focus()`}),`. The element that gets focus then exists, and has its new name, description, and state.`]}),`
`,(0,F.jsxs)(n.li,{children:[(0,F.jsxs)(n.strong,{children:[`Keep the `,(0,F.jsx)(n.code,{children:`File`}),` for later.`]}),` If a separate button submits the form, keep the chosen `,(0,F.jsx)(n.code,{children:`File`}),` in state and pass it to the submit handler.`]}),`
`]})]})}function MDXContent(e={}){let{wrapper:t}={...s(),...e.components};return t?(0,F.jsx)(t,{...e,children:(0,F.jsx)(_createMdxContent,{...e})}):_createMdxContent(e)}var F;function init_selecting_local_files(){return(init_selecting_local_files=e((()=>{F=o(),c(),n(),d(),g(),v(),p(),b(),S(),l(),init_file_picker_button(),init_file_picker_import(),init_file_picker_menu(),init_file_picker_drop_zone(),init_file_picker_multiple(),init_file_picker_upload(),init_file_picker_panel(),init_file_picker_preview(),init_file_picker_preview_module(),init_selected_file(),init_file_picker_module()})))()}init_selecting_local_files();export{MDXContent as default};