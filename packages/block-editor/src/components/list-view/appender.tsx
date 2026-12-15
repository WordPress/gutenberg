import type { CSSProperties } from 'react';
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
		const {
			setInsertedBlockClientId,
			appenderLabel: rootLabel,
			updateExpansion,
			renderAppender,
		} = useListViewContext();
		const insertedBlockClientId = useInsertedBlockClientId();

		const instanceId = useInstanceId( Appender );
		const { directInsert, hideInserter, onlyBlockLabel, appenderLabel } =
			useSelect(
				( select ) => {
					const {
						getAllowedBlocks,
						getBlockListSettings,
						getDirectInsertBlock,
						getTemplateLock,
						isZoomOut,
					} = unlock( select( blockEditorStore ) );
					const { getBlockType } = select( blocksStore );

					const settings = getBlockListSettings( clientId );
					const directInsertValue = settings?.directInsert || false;
					const templateLock = getTemplateLock( clientId );
					// `contentOnly` doesn't block insertion outright; `canInsertBlockType`
					// decides per container, and the Inserter renders nothing when no
					// block is insertable. Should be kept in sync with `canInsertBlockType`.
					const hideInserterValue =
						( !! templateLock && templateLock !== 'contentOnly' ) ||
						isZoomOut();

					const directInsertBlock =
						opensIntoOutline && directInsertValue
							? getDirectInsertBlock( clientId )
							: null;

					// The top-level + is named as the Inserter names it, for the
					// block it adds directly.
					const topLevelLabel =
						nestingLevel === 1 && directInsertBlock
							? getAppenderLabel(
									directInsertBlock,
									getBlockType( directInsertBlock.name )
								)
							: null;

					// A nested list that takes only one kind of block is named
					// for that block, as the Inserter names it: the block's own
					// appender label, or else "Add" and the block's title.
					const allowedBlocks =
						opensIntoOutline && nestingLevel > 1
							? getAllowedBlocks( clientId )
							: null;
					const onlyBlockType =
						allowedBlocks?.length === 1
							? ( allowedBlocks[ 0 ] as BlockType )
							: null;
					const onlyBlockLabelValue = onlyBlockType
						? ( getAppenderLabel(
								directInsertBlock?.name === onlyBlockType.name
									? directInsertBlock
									: {
											name: onlyBlockType.name,
											attributes: {},
										},
								onlyBlockType
							) ??
							sprintf(
								// translators: %s: the name of the block when there is only one
								_x(
									'Add %s',
									'directly add the only allowed block'
								),
								onlyBlockType.title.toLowerCase()
							) )
						: null;

					return {
						directInsert: directInsertValue,
						hideInserter: hideInserterValue,
						onlyBlockLabel: onlyBlockLabelValue,
						appenderLabel: topLevelLabel,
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

		// A custom appender handles its own insertion rules.
		if ( hideInserter && ! renderAppender ) {
			return null;
		}

		const descriptionId = `list-view-appender__${ instanceId }`;
		// With nested appenders, every + shows its name, so it needs no
		// tooltip. The top-level one is a button with its name beside the +,
		// given by the List View or as the Inserter would give it. A nested +
		// opens into an outline with its name: the only block its list takes,
		// as the Inserter names it, or else the block it adds to, so the
		// appenders of different lists can be told apart.
		const isTopLevel = nestingLevel === 1;
		let shownName;
		if ( ! opensIntoOutline ) {
			shownName = undefined;
		} else if ( isTopLevel && ( rootLabel || appenderLabel ) ) {
			shownName = rootLabel || appenderLabel;
		} else if ( ! isTopLevel && onlyBlockLabel ) {
			shownName = onlyBlockLabel;
		} else if ( ! isTopLevel && blockTitle ) {
			shownName = sprintf(
				/* translators: %s: The name of the block that the new block is added to. */
				__( 'Add to %s' ),
				blockTitle
			);
		} else {
			shownName = _x(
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
			<div
				className="list-view-appender"
				style={
					opensIntoOutline
						? // The anchors its line runs between: the icon of the
							// block it adds to, and the + or, while it shows,
							// the outline. React styles take custom properties.
							( {
								'--list-view-appender-parent-anchor': `--list-view-block-${ clientId }`,
								'--list-view-appender-anchor': `--list-view-appender-${ instanceId }`,
								'--list-view-appender-outline-anchor': `--list-view-appender-outline-${ instanceId }`,
							} as CSSProperties )
						: undefined
				}
			>
				{ renderAppender ? (
					renderAppender( {
						clientId,
						nestingLevel,
						blockCount,
						descriptionId,
						setInsertedBlockClientId,
						shownName: shownName ?? undefined,
						isTopLevel,
						opensIntoOutline,
						onInserted: ( insertedClientId: string ) => {
							setInsertedBlockClientId( insertedClientId );
							// The list stays open to show the new block.
							if ( nestingLevel > 1 && clientId ) {
								updateExpansion( {
									type: 'expand',
									clientIds: [ clientId ],
								} );
							}
						},
						ref,
						...props,
					} )
				) : (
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
							...( shownName && {
								label: shownName,
								showTooltip: false,
								children: isTopLevel ? (
									shownName
								) : (
									<span className="list-view-appender__outline">
										<span className="list-view-appender__label">
											{ shownName }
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
								// The list stays open to show the new block. An
								// empty block shows its appender expanded, but
								// would otherwise take the expansion of its level
								// once its first block is added.
								if ( nestingLevel > 1 && clientId ) {
									updateExpansion( {
										type: 'expand',
										clientIds: [ clientId ],
									} );
								}
							}
						} }
					/>
				) }
				<AriaReferencedText id={ descriptionId }>
					{ description }
				</AriaReferencedText>
			</div>
		);
	}
);
