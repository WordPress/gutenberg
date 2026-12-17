import { cloneBlock, createBlock, parse } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { store as editorStore } from '@wordpress/editor';
import { __, sprintf } from '@wordpress/i18n';
import { plus } from '@wordpress/icons';
import {
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
} from '@wordpress/ui';
import { unlock } from '@wordpress/routes-lock-unlock';

const PATTERN_POST_TYPE = 'wp_block';

interface InsertablePattern {
	id: number;
	wp_pattern_sync_status?: string;
	content?: { raw?: string } | string;
}

const isSynced = ( pattern: InsertablePattern ) =>
	pattern.wp_pattern_sync_status !== 'unsynced';

/*
 * What inserting the pattern adds: a synced pattern goes in as one block that
 * points to it, so edits to the pattern show wherever it's used. An unsynced
 * pattern's blocks are copied in.
 */
function getBlocks( pattern: InsertablePattern ): Block[] {
	if ( isSynced( pattern ) ) {
		return [ createBlock( 'core/block', { ref: pattern.id } ) ];
	}
	const content =
		typeof pattern.content === 'string'
			? pattern.content
			: ( pattern.content?.raw ?? '' );
	return parse( content );
}

/**
 * Inserts a pattern into whatever the editor has open, where the inserter
 * would insert a block. It shows only while the open document can take the
 * pattern, and never on the pattern itself.
 *
 * @param props         Component props.
 * @param props.pattern The pattern to insert, a `wp_block` record.
 * @param props.title   The pattern's title, for the label.
 */
export function InsertButton( {
	pattern,
	title,
}: {
	pattern: InsertablePattern;
	title: string;
} ) {
	// The top-level block names decide where the pattern can go.
	const names = useMemo(
		() => getBlocks( pattern ).map( ( block ) => block.name ),
		[ pattern ]
	);
	const rootClientId = useSelect(
		( select ) => {
			const { getCurrentPostType, getCurrentPostId } =
				select( editorStore );
			if (
				! names.length ||
				( getCurrentPostType() === PATTERN_POST_TYPE &&
					Number( getCurrentPostId() ) === pattern.id )
			) {
				return null;
			}
			const { getBlockInsertionPoint, getClosestAllowedInsertionPoint } =
				unlock( select( blockEditorStore ) );
			// The closest container that takes the pattern's blocks, as the
			// inserter finds, or `null` when none does.
			return getClosestAllowedInsertionPoint(
				names,
				getBlockInsertionPoint().rootClientId ?? ''
			) as string | null;
		},
		[ names, pattern.id ]
	);
	const registry = useRegistry();
	const { insertBlocks } = useDispatch( blockEditorStore );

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
		// Fresh client ids each time, so the same pattern can go in twice.
		insertBlocks(
			getBlocks( pattern ).map( ( block ) => cloneBlock( block ) ),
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
			/* translators: %s: pattern title. */
			label={ sprintf( __( 'Insert %s' ), title ) }
			onClick={ onInsert }
		/>
	);
}
