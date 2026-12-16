import { __, _x } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { decodeEntities } from '@wordpress/html-entities';
import { Tabs } from '@wordpress/ui';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import TrackTabList from '../track-tab-list';
import { sidebars } from './constants';

/**
 * The tabs of the panel of settings: the document's and the selected block's.
 *
 * @param props              Component props.
 * @param props.hasTrackTabs Whether the tabs are on a track that takes the
 *                           panel's width.
 */
export default function SidebarHeader( {
	hasTrackTabs,
}: {
	hasTrackTabs?: boolean;
} ) {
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

	let documentLabel: string;
	if ( isRevisionsMode ) {
		documentLabel = __( 'Revision' );
	} else if ( postTypeLabel ) {
		documentLabel = decodeEntities( postTypeLabel );
	} else {
		// translators: Default label for the Document sidebar tab, not selected.
		documentLabel = _x( 'Document', 'noun, panel' );
	}

	const tabs = (
		<>
			<Tabs.Tab value={ sidebars.document }>{ documentLabel }</Tabs.Tab>
			<Tabs.Tab value={ sidebars.block }>
				{ /* translators: Text label for the Block Settings Sidebar tab. */ }
				{ __( 'Block' ) }
			</Tabs.Tab>
		</>
	);

	if ( hasTrackTabs ) {
		return <TrackTabList>{ tabs }</TrackTabList>;
	}

	return (
		<Tabs.List
			className="editor-sidebar__panel-tablist"
			activateOnFocus={ false }
		>
			{ tabs }
		</Tabs.List>
	);
}
