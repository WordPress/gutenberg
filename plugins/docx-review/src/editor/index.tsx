import { useCommands } from '@wordpress/commands';
import { dispatch, useSelect } from '@wordpress/data';
import { PluginMoreMenuItem, store as editorStore } from '@wordpress/editor';
import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';
import { fetchReport } from './api.ts';
import type { Report } from './api.ts';
import { ExportModal } from './export-modal.tsx';
import { ImportModal } from './import-modal.tsx';
import { ResultsModal } from './results-modal.tsx';
import { useExport } from './use-export.ts';
import './style.css';

/** WordPress has no global for `@wordpress/interface`, only its store. */
const INTERFACE_STORE = { name: 'core/interface' } as any;

/** The sidebar that lists every note and suggestion of the post. */
const ALL_NOTES_SIDEBAR = 'edit-post/collab-history-sidebar';

/**
 * Whether the page was opened by an import. Read as the script loads, since the
 * editor rewrites the address once it is ready. A reload has no parameter, so
 * it shows the post and not the results again.
 */
let isFreshImport = new URLSearchParams( window.location.search ).has(
	'docx-review'
);

function DocxReview() {
	const postId = useSelect(
		( select ) =>
			( select( editorStore ) as any ).getCurrentPostId() as number,
		[]
	);
	const [ open, setOpen ] = useState< 'import' | 'results' | null >( null );
	const [ report, setReport ] = useState< Report | null >( null );
	const [ hasSource, setHasSource ] = useState( false );
	const { exportPost, result, dismiss } = useExport();

	useEffect( () => {
		if ( typeof postId !== 'number' ) {
			return;
		}
		let isCurrent = true;
		fetchReport( postId ).then(
			( response ) => {
				if ( ! isCurrent ) {
					return;
				}
				setReport( response.report );
				setHasSource( response.hasSource );
				if ( isFreshImport ) {
					isFreshImport = false;
					(
						dispatch( INTERFACE_STORE ) as any
					 ).enableComplementaryArea( 'core', ALL_NOTES_SIDEBAR );
					setOpen( response.report ? 'results' : null );
				}
			},
			// Without it there are no results to show, and nothing else fails.
			() => {}
		);
		return () => {
			isCurrent = false;
		};
	}, [ postId ] );

	// The menu items sit in a submenu, so the command palette has them too.
	useCommands( [
		{
			name: 'docx-review/import',
			label: __( 'Import Word document' ),
			callback: ( { close: closePalette }: { close: () => void } ) => {
				closePalette();
				setOpen( 'import' );
			},
		},
		{
			name: 'docx-review/export',
			label: __( 'Export as Word document' ),
			callback: ( { close: closePalette }: { close: () => void } ) => {
				closePalette();
				exportPost();
			},
		},
	] );

	const close = () => setOpen( null );
	return (
		<>
			<PluginMoreMenuItem onClick={ () => setOpen( 'import' ) }>
				{ __( 'Import Word document' ) }
			</PluginMoreMenuItem>
			<PluginMoreMenuItem onClick={ exportPost }>
				{ __( 'Export as Word document' ) }
			</PluginMoreMenuItem>
			{ report && (
				<PluginMoreMenuItem onClick={ () => setOpen( 'results' ) }>
					{ __( 'Word import results' ) }
				</PluginMoreMenuItem>
			) }
			{ result && <ExportModal { ...result } onClose={ dismiss } /> }
			{ open === 'import' && <ImportModal onClose={ close } /> }
			{ open === 'results' && report && (
				<ResultsModal
					post={ postId }
					report={ report }
					hasSource={ hasSource }
					onRemoved={ () => setHasSource( false ) }
					onClose={ close }
				/>
			) }
		</>
	);
}

registerPlugin( 'docx-review', { render: DocxReview } );
