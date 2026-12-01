import { store as blocksStore } from '@wordpress/blocks';
import type { Block, BlockType } from '@wordpress/blocks';
import { useInstanceId } from '@wordpress/compose';
import { speak } from '@wordpress/a11y';
import { useSelect } from '@wordpress/data';
import { forwardRef, useEffect } from '@wordpress/element';
import { __, _x, sprintf } from '@wordpress/i18n';
import { store as blockEditorStore } from '../../store';
import useBlockDisplayTitle from '../block-title/use-block-display-title';
import { useInsertedBlockClientId, useListViewContext } from './context';
import Inserter from '../inserter';
import { getAppenderLabel } from '../inserter/get-appender-label';
import AriaReferencedText from './aria-referenced-text';
import { unlock } from '../../lock-unlock';
import type { ListViewAppenderProps } from './types';

export const Appender = forwardRef< HTMLElement, ListViewAppenderProps >(
	(
		{ nestingLevel, blockCount, clientId, opensIntoOutline, ...props },
		ref
	) => {
		const { setInsertedBlockClientId } = useListViewContext();
		const insertedBlockClientId = useInsertedBlockClientId();

		const instanceId = useInstanceId( Appender );
		const { directInsert, hideInserter, onlyBlockTitle, appenderLabel } =
			useSelect(
				( select ) => {
					const {
						getAllowedBlocks,
						getBlockListSettings,
						getDirectInsertBlock,
						getTemplateLock,
						isZoomOut,
					} = unlock( select( blockEditorStore ) );

					const settings = getBlockListSettings( clientId );
					const directInsertValue = settings?.directInsert || false;
					const templateLock = getTemplateLock( clientId );
					// `contentOnly` doesn't block insertion outright; `canInsertBlockType`
					// decides per container, and the Inserter renders nothing when no
					// block is insertable. Should be kept in sync with `canInsertBlockType`.
					const hideInserterValue =
						( !! templateLock && templateLock !== 'contentOnly' ) ||
						isZoomOut();

					const allowedBlocks = opensIntoOutline
						? getAllowedBlocks( clientId )
						: null;
					// The top-level + is named as the Inserter names it, for the
					// block it adds directly.
					const directInsertBlock =
						opensIntoOutline &&
						nestingLevel === 1 &&
						directInsertValue
							? getDirectInsertBlock( clientId )
							: null;

					return {
						directInsert: directInsertValue,
						hideInserter: hideInserterValue,
						onlyBlockTitle:
							allowedBlocks?.length === 1
								? ( allowedBlocks[ 0 ] as BlockType ).title
								: undefined,
						appenderLabel: getAppenderLabel(
							directInsertBlock,
							directInsertBlock
								? select( blocksStore ).getBlockType(
										directInsertBlock.name
									)
								: null
						),
					};
				},
				[ clientId, nestingLevel, opensIntoOutline ]
			);

		const blockTitle = useBlockDisplayTitle( {
			clientId,
			context: 'list-view',
		} );

		const insertedBlockTitle = useBlockDisplayTitle( {
			clientId: insertedBlockClientId,
			context: 'list-view',
		} );

		useEffect( () => {
			if ( ! insertedBlockTitle?.length ) {
				return;
			}

			speak(
				sprintf(
					// translators: %s: name of block being inserted (i.e. Paragraph, Image, Group etc)
					__( '%s block inserted' ),
					insertedBlockTitle
				),
				'assertive'
			);
		}, [ insertedBlockTitle ] );

		if ( hideInserter ) {
			return null;
		}

		const descriptionId = `list-view-appender__${ instanceId }`;
		// A + that opens into an outline shows its name there, so it needs no
		// tooltip. A nested + is named for the block it adds to, so the
		// appenders of different lists can be told apart, or, when its list
		// takes only one kind of block, for that block. The top-level + is
		// named as the Inserter would name it.
		let outlineLabel;
		if ( ! opensIntoOutline ) {
			outlineLabel = undefined;
		} else if ( nestingLevel === 1 && appenderLabel ) {
			outlineLabel = appenderLabel;
		} else if ( onlyBlockTitle ) {
			outlineLabel = sprintf(
				// translators: %s: the name of the block when there is only one
				_x( 'Add %s', 'directly add the only allowed block' ),
				onlyBlockTitle.toLowerCase()
			);
		} else if ( nestingLevel > 1 ) {
			outlineLabel = sprintf(
				/* translators: %s: The name of the block that the new block is added to. */
				__( 'Add to %s' ),
				// `sprintf` formats any value for `%s`.
				blockTitle as string
			);
		} else {
			outlineLabel = _x(
				'Add block',
				'Generic label for block inserter button'
			);
		}
		const description = sprintf(
			/* translators: 1: The name of the block. 2: The numerical position of the block. 3: The level of nesting for the block. */
			__( 'Append to %1$s block at position %2$d, Level %3$d' ),
			// `sprintf` formats any value for `%s`.
			blockTitle as string,
			blockCount + 1,
			nestingLevel
		);

		return (
			<div className="list-view-appender">
				<Inserter
					ref={ ref }
					rootClientId={ clientId }
					position="bottom right"
					isAppender
					selectBlockOnInsert={ false }
					shouldDirectInsert={ directInsert }
					__experimentalIsQuick
					{ ...props }
					toggleProps={ {
						'aria-describedby': descriptionId,
						...( outlineLabel && {
							label: outlineLabel,
							showTooltip: false,
							children: (
								<span className="list-view-appender__outline">
									<span className="list-view-appender__label">
										{ outlineLabel }
									</span>
								</span>
							),
						} ),
					} }
					onSelectOrClose={ ( maybeInsertedBlock?: Block ) => {
						if ( maybeInsertedBlock?.clientId ) {
							setInsertedBlockClientId(
								maybeInsertedBlock.clientId
							);
						}
					} }
				/>
				<AriaReferencedText id={ descriptionId }>
					{ description }
				</AriaReferencedText>
			</div>
		);
	}
);
