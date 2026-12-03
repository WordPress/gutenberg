import { useSelect } from '@wordpress/data';
import type { SelectFunction } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { ClientIdsTreeNode } from '../../store/types';
import { getAppendableClientIds } from './utils';

/**
 * Whether the List View offers an appender for the inner blocks of a block,
 * as the end of its expanded list or as the first item of an empty one. The
 * block must hold inner blocks and allow editing and inserting, and the List
 * View can leave out blocks by name, as the Navigation block does for its
 * links. Otherwise the row would hold nothing to focus, and the arrow keys
 * would stop at it, or it would add blocks the List View hides.
 *
 * @param select                The registry's select function.
 * @param clientId              The block.
 * @param hasInnerBlockAppender Whether a block gets an appender, given its name.
 */
function canAppendInListView(
	select: SelectFunction,
	clientId: string,
	hasInnerBlockAppender?: ( blockName: string ) => boolean
): boolean {
	const {
		canEditBlock,
		getBlockListSettings,
		getBlockName,
		getTemplateLock,
		isZoomOut,
	} = unlock( select( blockEditorStore ) );
	if ( ! getBlockListSettings( clientId ) || ! canEditBlock( clientId ) ) {
		return false;
	}
	const blockName = getBlockName( clientId );
	if (
		hasInnerBlockAppender &&
		( ! blockName || ! hasInnerBlockAppender( blockName ) )
	) {
		return false;
	}
	// Should be kept in sync with the appender's own check.
	const templateLock = getTemplateLock( clientId );
	return ! (
		( !! templateLock && templateLock !== 'contentOnly' ) ||
		isZoomOut()
	);
}

const NONE = {};

/**
 * The blocks that get an appender row for their inner blocks. They are worked
 * out once for the whole list, so a store change checks each block once, not
 * once for every branch above it.
 *
 * @param props
 * @param props.clientIdsTree           The List View's block tree.
 * @param props.showInnerBlockAppenders Whether nested appenders are shown.
 * @param props.hasInnerBlockAppender   Whether a block gets an appender, given its name.
 * @return The client IDs of the blocks that get one.
 */
export default function useListViewAppendableClientIds( {
	clientIdsTree,
	showInnerBlockAppenders,
	hasInnerBlockAppender,
}: {
	clientIdsTree: ClientIdsTreeNode[];
	showInnerBlockAppenders: boolean;
	hasInnerBlockAppender?: ( blockName: string ) => boolean;
} ): Partial< Record< string, true > > {
	return useSelect(
		( select ) =>
			showInnerBlockAppenders
				? getAppendableClientIds( clientIdsTree, ( clientId ) =>
						canAppendInListView(
							select,
							clientId,
							hasInnerBlockAppender
						)
					)
				: NONE,
		[ clientIdsTree, showInnerBlockAppenders, hasInnerBlockAppender ]
	);
}
