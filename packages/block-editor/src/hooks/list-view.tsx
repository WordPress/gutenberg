import { __ } from '@wordpress/i18n';
import { PanelBody } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { hasBlockSupport, getBlockType } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import { useContext } from '@wordpress/element';
import { store as blockEditorStore } from '../store';
import { PrivateListView } from '../components/list-view';
import InspectorControls from '../components/inspector-controls/fill';
import { PrivateBlockContext } from '../components/block-list/private-block-context';
import useListViewPanelState from '../components/use-list-view-panel-state';
import { unlock } from '../lock-unlock';
import { isSingleColumnBlockInspector } from '../components/inspector-controls-tabs/utils';

export const LIST_VIEW_SUPPORT_KEY = 'listView';

/**
 * Check if the block has list view support.
 *
 * @param nameOrType Block name or block type object.
 * @return Whether the block has list view support.
 */
export function hasListViewSupport( nameOrType: string | BlockType ): boolean {
	return hasBlockSupport( nameOrType, LIST_VIEW_SUPPORT_KEY );
}

/**
 * Inspector controls panel for list view.
 *
 * @param props          Component props.
 * @param props.clientId Block client ID.
 * @param props.name     Block name.
 * @return List view inspector controls or null.
 */
export function ListViewPanel( {
	clientId,
	name,
}: {
	clientId: string;
	name: string;
} ) {
	const { isSelectionWithinCurrentSection, isMultiSelected } =
		useContext( PrivateBlockContext );

	const { isOpened, expandRevision, handleToggle } =
		useListViewPanelState( clientId );

	// eslint-disable-next-line @wordpress/no-unused-vars-before-return
	const { openListViewContentPanel } = unlock(
		useDispatch( blockEditorStore )
	);

	const { isEnabled, hasChildren, isNestedListView, isSelected } = useSelect(
		( select ) => {
			const {
				isBlockSelected,
				getBlockCount,
				getBlockParents,
				shouldRenderBlockListView,
			} = unlock( select( blockEditorStore ) );

			// Avoid showing List Views for both parent and child blocks that have support.
			// In this situation the parent will show the child in its list already.
			// Search parents to see if there's one that also has support, and if so skip rendering.
			// This matches closely the logic in the `BlockCard` component.
			const parents = getBlockParents( clientId, false );
			const _isNestedListView = parents.find( ( parentId: string ) =>
				shouldRenderBlockListView( parentId )
			);

			return {
				isEnabled: shouldRenderBlockListView( clientId ),
				hasChildren: !! getBlockCount( clientId ),
				isNestedListView: _isNestedListView,
				isSelected: isBlockSelected( clientId ),
			};
		},
		[ clientId ]
	);

	const blockType = getBlockType( name );
	const title = blockType?.title || name;

	const showBlockTitle = isSelectionWithinCurrentSection;

	// The List View only shows a single block's inner blocks. Inside a
	// pattern, the single-column inspector lists them in the pattern's
	// Content tree, and only shows this panel once it drills in to the
	// block.
	if (
		! isEnabled ||
		isNestedListView ||
		isMultiSelected ||
		( showBlockTitle && isSingleColumnBlockInspector() && ! isSelected )
	) {
		return null;
	}
	// In pattern editing, several blocks' lists can show at once, so each
	// is named after its block. Otherwise the List View tab gives the panel
	// its context. Without tabs, the panel needs a title of its own, and
	// the block's name would repeat the block card above it. The
	// single-column inspector shows one block at a time, in patterns too.
	let panelTitle;
	if ( isSingleColumnBlockInspector() ) {
		panelTitle = __( 'Items' );
	} else if ( showBlockTitle ) {
		panelTitle = title;
	}

	return (
		<InspectorControls group="list">
			<PanelBody
				title={ panelTitle }
				opened={ isOpened }
				onToggle={ handleToggle }
			>
				{ ! hasChildren && (
					<p className="block-editor-block-inspector__no-blocks">
						{ __( 'No items yet.' ) }
					</p>
				) }
				<PrivateListView
					key={ `${ clientId }-${ expandRevision }` }
					rootClientId={ clientId }
					isExpanded
					description={ title }
					showAppender
					onSelect={ openListViewContentPanel }
				/>
			</PanelBody>
		</InspectorControls>
	);
}

/**
 * Export block support definition.
 */
export default {
	edit: ListViewPanel,
	hasSupport: hasListViewSupport,
	attributeKeys: [],
	supportsPatternEditing: true,
};
