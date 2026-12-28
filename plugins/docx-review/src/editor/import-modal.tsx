import { speak } from '@wordpress/a11y';
import {
	Button as WCButton,
	DropZone,
	FormFileUpload,
	Modal,
	Notice as WCNotice,
	Spinner as WCSpinner,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { store as editorStore } from '@wordpress/editor';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	checkSize,
	messageOf,
	sendImport,
	settings,
	UserError,
} from './api.ts';
import { fitPayloads } from './fit-payloads.ts';
import { readDocx, toWordPress } from './converter.ts';

const MIME_TYPE =
	'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Lets the browser paint before work that blocks it. */
const paint = () => new Promise( ( resolve ) => setTimeout( resolve, 50 ) );

export function ImportModal( { onClose }: { onClose: () => void } ) {
	const [ step, setStep ] = useState< string | null >( null );
	const [ error, setError ] = useState< string | null >( null );
	const { postId, postType, isEmpty } = useSelect( ( select ) => {
		const editor: any = select( editorStore );
		return {
			postId: editor.getCurrentPostId(),
			postType: editor.getCurrentPostType(),
			// Only an empty, unpublished post is written into: an import
			// never replaces anything.
			isEmpty:
				editor.isEditedPostEmpty() &&
				! editor.getEditedPostAttribute( 'title' ) &&
				[ 'auto-draft', 'draft' ].includes(
					editor.getCurrentPostAttribute( 'status' )
				),
		};
	}, [] );

	const showStep = ( message: string ) => {
		setStep( message );
		speak( message, 'polite' );
	};

	async function run( file: File | undefined ) {
		if ( ! file || step ) {
			return;
		}
		setError( null );
		try {
			if ( ! /\.docx$/i.test( file.name ) ) {
				throw new UserError(
					__(
						'Choose a Word file that ends in .docx. In Google Docs, select File, then Download, then Microsoft Word.'
					)
				);
			}
			checkSize( file.size );
			showStep( __( 'Reading the file…' ) );
			await paint();
			const bytes = new Uint8Array( await file.arrayBuffer() );
			let result;
			try {
				result = fitPayloads(
					toWordPress( readDocx( bytes ) ),
					settings.maxPayloadSize,
					__(
						'A tracked change is too large for one suggestion. The post has the text from before that change.'
					)
				);
			} catch ( failure ) {
				window.console.error( failure );
				throw new UserError(
					__(
						'This file could not be read. Open it in Word or Google Docs, save it again as .docx, and try once more.'
					)
				);
			}
			showStep( __( 'Saving text, suggestions, and comments…' ) );
			const imported = await sendImport( {
				file,
				bytes,
				result,
				post: isEmpty ? postId : 0,
				postType,
			} );
			const url = new URL( imported.link, window.location.href );
			url.searchParams.set( 'docx-review', 'imported' );
			window.location.assign( url.href );
		} catch ( failure ) {
			const message = messageOf(
				failure,
				__(
					'The file could not be imported. Check your connection and try again.'
				)
			);
			setStep( null );
			setError( message );
			speak( message, 'assertive' );
		}
	}

	return (
		<Modal
			title={ __( 'Import Word document' ) }
			onRequestClose={ () => ! step && onClose() }
			isDismissible={ ! step }
			size="medium"
			className="docx-review-import"
		>
			{ error && (
				<WCNotice status="error" isDismissible={ false }>
					{ error }
				</WCNotice>
			) }
			<p>
				{ __(
					'Tracked changes become suggestions and comments become notes, each with the name and date from the file.'
				) }{ ' ' }
				{ isEmpty
					? __( 'The text goes into this post.' )
					: __(
							'This post already has content, so the file opens as a new draft.'
						) }
			</p>
			<div className="docx-review-import__zone" aria-busy={ !! step }>
				{ step ? (
					<p className="docx-review-import__step">
						<WCSpinner />
						{ step }
					</p>
				) : (
					<>
						<DropZone
							label={ __( 'Drop the file to import it' ) }
							onFilesDrop={ ( files: File[] ) =>
								run( files[ 0 ] )
							}
						/>
						<p>{ __( 'Drop a .docx file here' ) }</p>
						<FormFileUpload
							accept={ `.docx,${ MIME_TYPE }` }
							onChange={ (
								event: React.ChangeEvent< HTMLInputElement >
							) => {
								const file = event.currentTarget.files?.[ 0 ];
								// So that choosing the same file again is a change.
								event.currentTarget.value = '';
								run( file );
							} }
							render={ ( {
								openFileDialog,
							}: {
								openFileDialog: () => void;
							} ) => (
								<WCButton
									__next40pxDefaultSize
									variant="primary"
									onClick={ openFileDialog }
								>
									{ __( 'Choose file' ) }
								</WCButton>
							) }
						/>
					</>
				) }
			</div>
			<p className="docx-review-import__help">
				{ __(
					'From Google Docs, select File, then Download, then Microsoft Word (.docx).'
				) }
			</p>
		</Modal>
	);
}
