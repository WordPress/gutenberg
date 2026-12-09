import type { Block, BlockEditProps } from '@wordpress/blocks';
import { __, _x, _n, sprintf } from '@wordpress/i18n';
import { useMemo } from '@wordpress/element';
import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import {
	ToggleControl,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { __unstableSerializeAndClean } from '@wordpress/blocks';
import { useEntityProp, useEntityBlockEditor } from '@wordpress/core-data';
import { count as wordCount } from '@wordpress/wordcount';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type { PostTimeToReadAttributes, PostTimeToReadContext } from './types';

/**
 * Removes the blocks omitted from the published content, with their inner blocks.
 *
 * @param blocks Blocks to filter.
 *
 * @return Blocks shown on the published content.
 */
function removeHiddenBlocks( blocks: Block[] ): Block[] {
	return blocks
		.filter( ( block ) => {
			const metadata = block.attributes?.metadata as
				{ blockVisibility?: unknown } | undefined;
			return metadata?.blockVisibility !== false;
		} )
		.map( ( block ) => ( {
			...block,
			innerBlocks: removeHiddenBlocks( block.innerBlocks ?? [] ),
		} ) );
}

function PostTimeToReadEdit( {
	attributes,
	setAttributes,
	context,
}: BlockEditProps< PostTimeToReadAttributes > & {
	context: PostTimeToReadContext;
} ) {
	const { displayAsRange, displayMode, averageReadingSpeed } = attributes;
	const { postId, postType } = context;
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	const [ contentStructure ] = useEntityProp<
		string | ( ( args: { blocks?: Block[] } ) => string )
	>( 'postType', postType!, 'content', postId );

	const [ blocks ] = useEntityBlockEditor( 'postType', postType!, {
		id: postId,
	} );

	const displayString = useMemo( () => {
		// Replicates the logic found in getEditedPostContent().
		let content: string | undefined;
		const visibleBlocks = blocks && removeHiddenBlocks( blocks );
		if ( contentStructure instanceof Function ) {
			content = contentStructure( { blocks: visibleBlocks } );
		} else if ( visibleBlocks ) {
			// If we have parsed blocks already, they should be our source of truth.
			// Parsing applies block deprecations and legacy block conversions that
			// unparsed content will not have.
			content = __unstableSerializeAndClean( visibleBlocks );
		} else {
			content = contentStructure;
		}

		/*
		 * translators: If your word count is based on single characters (e.g. East Asian characters),
		 * enter 'characters_excluding_spaces' or 'characters_including_spaces'. Otherwise, enter 'words'.
		 * Do not translate into your own language.
		 */
		const wordCountType = _x(
			'words',
			'Word count type. Do not translate!'
		) as Parameters< typeof wordCount >[ 1 ];

		const totalWords = wordCount( content || '', wordCountType );

		// Fall back to the default reading speed to avoid a division by zero.
		const readingSpeed =
			averageReadingSpeed && averageReadingSpeed > 0
				? averageReadingSpeed
				: 189;

		// Add "time to read" part, if enabled.
		if ( displayMode === 'time' ) {
			if ( displayAsRange ) {
				let maxMinutes = Math.max(
					1,
					Math.round( ( totalWords / readingSpeed ) * 1.2 )
				);
				const minMinutes = Math.max(
					1,
					Math.round( ( totalWords / readingSpeed ) * 0.8 )
				);

				if ( minMinutes === maxMinutes ) {
					maxMinutes = maxMinutes + 1;
				}
				// translators: 1: minimum minutes, 2: maximum minutes to read the post.
				const rangeLabel = _x(
					'%1$s–%2$s minutes',
					'Range of minutes to read'
				);
				return sprintf(
					rangeLabel,
					String( minMinutes ),
					String( maxMinutes )
				);
			}
			const minutesToRead = Math.max(
				1,
				Math.round( totalWords / readingSpeed )
			);

			return sprintf(
				/* translators: %s: the number of minutes to read the post. */
				_n( '%s minute', '%s minutes', minutesToRead ),
				String( minutesToRead )
			);
		}

		// Add "word count" part, if enabled.
		if ( displayMode === 'words' ) {
			return wordCountType === 'words'
				? sprintf(
						/* translators: %s: the number of words in the post. */
						_n( '%s word', '%s words', totalWords ),
						totalWords.toLocaleString()
					)
				: sprintf(
						/* translators: %s: the number of characters in the post. */
						_n( '%s character', '%s characters', totalWords ),
						totalWords.toLocaleString()
					);
		}
		return undefined;
	}, [
		contentStructure,
		blocks,
		displayAsRange,
		displayMode,
		averageReadingSpeed,
	] );

	const blockProps = useBlockProps();

	return (
		<>
			{ displayMode === 'time' && (
				<InspectorControls>
					<ToolsPanel
						label={ __( 'Settings' ) }
						resetAll={ () => {
							setAttributes( {
								displayAsRange: true,
							} );
						} }
						dropdownMenuProps={ dropdownMenuProps }
					>
						<ToolsPanelItem
							isShownByDefault
							label={ _x(
								'Display as range',
								'Turns reading time range display on or off'
							) }
							hasValue={ () => ! displayAsRange }
							onDeselect={ () => {
								setAttributes( {
									displayAsRange: true,
								} );
							} }
						>
							<ToggleControl
								label={ __( 'Display as range' ) }
								checked={ !! displayAsRange }
								onChange={ () =>
									setAttributes( {
										displayAsRange: ! displayAsRange,
									} )
								}
							/>
						</ToolsPanelItem>
					</ToolsPanel>
				</InspectorControls>
			) }
			<div { ...blockProps }>{ displayString }</div>
		</>
	);
}

export default PostTimeToReadEdit;
