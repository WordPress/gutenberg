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

	const {
		isEnabled,
		hasChildren,
		isNestedListView,
		hasMultipleListViewBlocks,
	} = useSelect(
		( select ) => {
			const {
				getBlockCount,
				getBlockParents,
				shouldRenderBlockListView,
				getParentSectionBlock,
				getClientIdsOfDescendants,
			} = unlock( select( blockEditorStore ) );

			// Avoid showing List Views for both parent and child blocks that have support.
			// In this situation the parent will show the child in its list already.
			// Search parents to see if there's one that also has support, and if so skip rendering.
			// This matches closely the logic in the `BlockCard` component.
			const parents = getBlockParents( clientId, false );
			const _isNestedListView = parents.find( ( parentId: string ) =>
				shouldRenderBlockListView( parentId )
			);

			const sectionClientId = getParentSectionBlock( clientId );
			let _hasMultipleListViewBlocks = false;
			if ( sectionClientId ) {
				const descendants =
					getClientIdsOfDescendants( sectionClientId );
				const listViewBlocks = descendants.filter( ( id: string ) =>
					shouldRenderBlockListView( id )
				);
				_hasMultipleListViewBlocks = listViewBlocks.length > 1;
			}

			return {
				isEnabled: shouldRenderBlockListView( clientId ),
				hasChildren: !! getBlockCount( clientId ),
				isNestedListView: _isNestedListView,
				hasMultipleListViewBlocks: _hasMultipleListViewBlocks,
			};
		},
		[ clientId ]
	);

	const blockType = getBlockType( name );
	const title = blockType?.title || name;

	// The List View only shows a single block's inner blocks.
	if ( ! isEnabled || isNestedListView || isMultiSelected ) {
		return null;
	}

	const showBlockTitle = isSelectionWithinCurrentSection;

	return (
		<InspectorControls group="list">
			<PanelBody
				title={ showBlockTitle ? title : undefined }
				opened={ isOpened }
				onToggle={ handleToggle }
				collapsible={ hasMultipleListViewBlocks }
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
