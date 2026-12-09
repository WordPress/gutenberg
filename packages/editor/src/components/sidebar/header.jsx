import { __, _n, _x, sprintf } from '@wordpress/i18n';
import { useDispatch, useSelect } from '@wordpress/data';
import { decodeEntities } from '@wordpress/html-entities';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as blocksStore } from '@wordpress/blocks';
import {
	// The site editor's columns are built with `@wordpress/ui`.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Breadcrumb,
	Tabs,
} from '@wordpress/ui';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { sidebars } from './constants';

/**
 * The label of the document's settings: its post type, such as Page.
 *
 * @return {string} The label.
 */
function useDocumentLabel() {
	const { postTypeLabel, isRevisionsMode } = useSelect( ( select ) => {
		const { getPostTypeLabel } = select( editorStore );
		const { isRevisionsMode: _isRevisionsMode } = unlock(
			select( editorStore )
		);
		return {
			postTypeLabel: getPostTypeLabel(),
			isRevisionsMode: _isRevisionsMode(),
		};
	}, [] );

	let documentLabel;
	if ( isRevisionsMode ) {
		documentLabel = __( 'Revision' );
	} else if ( postTypeLabel ) {
		documentLabel = decodeEntities( postTypeLabel );
	} else {
		// translators: Default label for the Document sidebar tab, not selected.
		documentLabel = _x( 'Document', 'noun, panel' );
	}
	return documentLabel;
}

export default function SidebarHeader() {
	const documentLabel = useDocumentLabel();
	return (
		<Tabs.List
			className="editor-sidebar__panel-tablist"
			activateOnFocus={ false }
		>
			<Tabs.Tab value={ sidebars.document }>{ documentLabel }</Tabs.Tab>
			<Tabs.Tab value={ sidebars.block }>
				{ /* translators: Text label for the Block Settings Sidebar tab. */ }
				{ __( 'Block' ) }
			</Tabs.Tab>
		</Tabs.List>
	);
}

/**
 * The site editor's settings header: a breadcrumb from the document to the
 * selected block, in place of the Page | Block tabs. The settings follow the
 * selection, so going up to the document clears it.
 */
export function SidebarTrail() {
	const documentLabel = useDocumentLabel();
	const blockLabel = useSelect( ( select ) => {
		const {
			getBlockSelectionStart,
			getSelectedBlockClientIds,
			getBlockName,
		} = select( blockEditorStore );
		const count = getSelectedBlockClientIds().length;
		if ( count > 1 ) {
			return sprintf(
				/* translators: %d: number of blocks selected. */
				_n( '%d block', '%d blocks', count ),
				count
			);
		}
		const start = getBlockSelectionStart();
		if ( start ) {
			return (
				select( blocksStore ).getBlockType( getBlockName( start ) )
					?.title ?? __( 'Block' )
			);
		}
		return null;
	}, [] );
	const { clearSelectedBlock } = useDispatch( blockEditorStore );

	return (
		<Breadcrumb.Root
			className="editor-sidebar__trail"
			aria-label={ __( 'Settings' ) }
		>
			{ blockLabel && (
				<Breadcrumb.ButtonItem onClick={ () => clearSelectedBlock() }>
					{ documentLabel }
				</Breadcrumb.ButtonItem>
			) }
			<Breadcrumb.CurrentItem
				aria-current="true"
				key={ blockLabel ?? documentLabel }
			>
				{ blockLabel ?? documentLabel }
			</Breadcrumb.CurrentItem>
		</Breadcrumb.Root>
	);
}
