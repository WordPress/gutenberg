import {
	BlockControls,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { createHigherOrderComponent } from '@wordpress/compose';
import { useSelect, useDispatch } from '@wordpress/data';
import { addFilter } from '@wordpress/hooks';
import type { Block } from '@wordpress/blocks';
import { MoveToWidgetArea, getWidgetIdFromBlock } from '@wordpress/widgets';
import {
	useSidebarControls,
	useActiveSidebarControl,
} from '../components/sidebar-controls';
import { useFocusControl } from '../components/focus-control';
import { blockToWidget } from '../utils';

const withMoveToSidebarToolbarItem = createHigherOrderComponent(
	( BlockEdit ) => ( props ) => {
		const sidebarControls = useSidebarControls();
		const activeSidebarControl = useActiveSidebarControl();
		const hasMultipleSidebars = sidebarControls?.length > 1;
		const blockName = props.name;
		const clientId = props.clientId;
		const canInsertBlockInSidebar = useSelect(
			( select ) => {
				// Use an empty string to represent the root block list, which
				// in the customizer editor represents a sidebar/widget area.
				return select( blockEditorStore ).canInsertBlockType(
					blockName,
					''
				);
			},
			[ blockName ]
		);
		const { getBlocksByClientId, getMultiSelectedBlockClientIds } =
			useSelect( blockEditorStore );
		const { removeBlocks } = useDispatch( blockEditorStore );
		const [ , focusWidget ] = useFocusControl()!;

		function moveToSidebar( sidebarControlId: string ) {
			const newSidebarControl = sidebarControls.find(
				( sidebarControl ) => sidebarControl.id === sidebarControlId
			)!;

			// The toolbar shows this control for the first block of a
			// multiselection, so move every selected block, not only this one.
			const multiSelectedClientIds = getMultiSelectedBlockClientIds();
			const clientIds = multiSelectedClientIds.includes( clientId )
				? multiSelectedClientIds
				: [ clientId ];
			const blocks = (
				getBlocksByClientId( clientIds ) as ( Block | null )[]
			 ).filter( ( block ): block is Block => !! block );

			/**
			 * Blocks with a widgetId are widgets: move their ids to the other
			 * sidebar.
			 */
			const widgetIds = blocks
				.map( ( block ) => getWidgetIdFromBlock( block ) )
				.filter( ( id ): id is string => !! id );
			if ( widgetIds.length ) {
				const oldSetting = activeSidebarControl!.setting;
				const newSetting = newSidebarControl.setting;

				oldSetting(
					oldSetting().filter( ( id ) => ! widgetIds.includes( id ) )
				);
				newSetting( [ ...newSetting(), ...widgetIds ] );
			}

			/**
			 * Blocks without a widgetId are most likely inner blocks.
			 * First, remove them from the original sidebar,
			 * then, create new widgets in the new sidebar and get back their
			 * widgetIds.
			 */
			const innerBlocks = blocks.filter(
				( block ) => ! getWidgetIdFromBlock( block )
			);
			let addedWidgetIds: string[] = [];
			if ( innerBlocks.length ) {
				const sidebarAdapter = newSidebarControl.sidebarAdapter;

				removeBlocks( innerBlocks.map( ( block ) => block.clientId ) );
				// New widgets are added last, so their ids are the last ones.
				addedWidgetIds = sidebarAdapter
					.setWidgets( [
						...sidebarAdapter.getWidgets(),
						...innerBlocks.map( ( block ) =>
							blockToWidget( block )
						),
					] )
					.slice( -innerBlocks.length )
					.filter( ( id ): id is string => !! id );
			}

			// Move focus to the first moved widget and expand the sidebar.
			const firstWidgetId = widgetIds[ 0 ] ?? addedWidgetIds[ 0 ];
			if ( firstWidgetId ) {
				focusWidget( firstWidgetId );
			}
		}

		return (
			<>
				<BlockEdit key="edit" { ...props } />
				{ hasMultipleSidebars && canInsertBlockInSidebar && (
					<BlockControls>
						<MoveToWidgetArea
							widgetAreas={ sidebarControls.map(
								( sidebarControl ) => ( {
									id: sidebarControl.id,
									name: sidebarControl.params.label,
									description:
										sidebarControl.params.description,
								} )
							) }
							currentWidgetAreaId={ activeSidebarControl?.id }
							onSelect={ moveToSidebar }
						/>
					</BlockControls>
				) }
			</>
		);
	},
	'withMoveToSidebarToolbarItem'
);

addFilter(
	'editor.BlockEdit',
	'core/customize-widgets/block-edit',
	withMoveToSidebarToolbarItem
);
