import type { Block, BlockType } from '@wordpress/blocks';
import { useSelect } from '@wordpress/data';
import { forwardRef } from '@wordpress/element';
import { __, _x, sprintf } from '@wordpress/i18n';
import { store as blockEditorStore } from '../../store';
import useBlockDisplayTitle from '../block-title/use-block-display-title';
import Inserter from '../inserter';
import type { ListViewBlockAppenderProps } from './types';

/**
 * The + in a List View row, which adds a block at the end of that row's inner
 * blocks.
 */
export const ListViewBlockAppender = forwardRef<
	HTMLElement,
	ListViewBlockAppenderProps
>(
	(
		{
			clientId,
			tabIndex,
			onFocus,
			updateExpansion,
			setInsertedBlockClientId,
		},
		ref
	) => {
		const { directInsert, onlyBlockTitle } = useSelect(
			( select ) => {
				const { getAllowedBlocks, getBlockListSettings } =
					select( blockEditorStore );
				const allowedBlocks = getAllowedBlocks( clientId );
				return {
					// A function, which is deprecated, is called by the
					// inserter's own `getDirectInsertBlock`, so only whether it
					// is set matters here.
					directInsert:
						!! getBlockListSettings( clientId )?.directInsert,
					onlyBlockTitle:
						allowedBlocks?.length === 1
							? ( allowedBlocks[ 0 ] as BlockType ).title
							: undefined,
				};
			},
			[ clientId ]
		);

		const blockTitle = useBlockDisplayTitle( {
			clientId,
			context: 'list-view',
		} );

		return (
			<Inserter
				ref={ ref }
				rootClientId={ clientId }
				position="bottom right"
				isAppender
				selectBlockOnInsert={ false }
				shouldDirectInsert={ directInsert }
				__experimentalIsQuick
				toggleProps={ {
					// A + whose list takes only one kind of block is named for
					// that block, as the Inserter names it. Other ones are named
					// for the block they add to, so they can be told apart.
					label: onlyBlockTitle
						? sprintf(
								// translators: %s: the name of the block when there is only one
								_x(
									'Add %s',
									'directly add the only allowed block'
								),
								onlyBlockTitle.toLowerCase()
							)
						: sprintf(
								/* translators: %s: The name of the block that the new block is added to. */
								__( 'Add to %s' ),
								// `sprintf` formats any value for `%s`.
								blockTitle as string
							),
					className: 'block-editor-list-view-block__appender',
					size: 'small',
					tabIndex,
					onFocus,
				} }
				onSelectOrClose={ ( maybeInsertedBlock?: Block ) => {
					if ( maybeInsertedBlock?.clientId ) {
						setInsertedBlockClientId( maybeInsertedBlock.clientId );
						updateExpansion( {
							type: 'expand',
							clientIds: [ clientId ],
						} );
					}
				} }
			/>
		);
	}
);
