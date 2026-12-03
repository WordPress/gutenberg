import { createBlock } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as editorStore } from '@wordpress/editor';
import { __, sprintf } from '@wordpress/i18n';
import { plus } from '@wordpress/icons';
import {
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
} from '@wordpress/ui';
import { unlock } from '@wordpress/routes-lock-unlock';

const NAVIGATION_BLOCK = 'core/navigation';

/**
 * Inserts a menu into whatever the editor has open, as a Navigation block
 * that uses it, where the inserter would insert a block. It shows only while
 * the open document can take a Navigation block, and not while a menu is
 * open.
 *
 * @param props        Component props.
 * @param props.menuId The menu to insert, a `wp_navigation` record's id.
 * @param props.title  The menu's title, for the label.
 */
export function InsertButton( {
	menuId,
	title,
}: {
	menuId: number;
	title: string;
} ) {
	const rootClientId = useSelect( ( select ) => {
		if ( select( editorStore ).getCurrentPostType() === 'wp_navigation' ) {
			return null;
		}
		const { getBlockInsertionPoint, getClosestAllowedInsertionPoint } =
			unlock( select( blockEditorStore ) );
		// The closest container that takes a Navigation block, as the
		// inserter finds, or `null` when none does.
		return getClosestAllowedInsertionPoint(
			NAVIGATION_BLOCK,
			getBlockInsertionPoint().rootClientId ?? ''
		) as string | null;
	}, [] );
	const registry = useRegistry();
	const { insertBlock } = useDispatch( blockEditorStore );

	if ( rootClientId === null ) {
		return null;
	}

	const onInsert = () => {
		const { getBlockInsertionPoint, getBlockOrder } =
			registry.select( blockEditorStore );
		const insertionPoint = getBlockInsertionPoint();
		// After the selected block when it's in the container, or else at the
		// container's end.
		const index =
			( insertionPoint.rootClientId ?? '' ) === rootClientId
				? insertionPoint.index
				: getBlockOrder( rootClientId ).length;
		insertBlock(
			createBlock( NAVIGATION_BLOCK, { ref: menuId } ),
			index,
			rootClientId || undefined
		);
	};

	return (
		<IconButton
			icon={ plus }
			size="small"
			variant="minimal"
			tone="neutral"
			/* translators: %s: menu title. */
			label={ sprintf( __( 'Insert %s' ), title ) }
			onClick={ onInsert }
		/>
	);
}
