import { useSelect, useDispatch } from '@wordpress/data';
import {
	createBlocksFromInnerBlocksTemplate,
	store as blocksStore,
} from '@wordpress/blocks';
import type { BlockTypeIcon, TemplateItem } from '@wordpress/blocks';
import { useState } from '@wordpress/element';
import {
	store as blockEditorStore,
	__experimentalBlockVariationPicker,
	useBlockProps,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { Button as WCButton } from '@wordpress/components';
import type { IconType } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useResizeObserver } from '@wordpress/compose';
import { useScopedBlockVariations } from '../utils';
import { useBlockPatterns } from './pattern-selection';
import QueryToolbar from './query-toolbar';
import type {
	QueryPlaceholderProps,
	QueryVariationPickerProps,
} from '../types';
import { unlock } from '../../lock-unlock';

const { Placeholder } = unlock( blockEditorPrivateApis );

export default function QueryPlaceholder( {
	attributes,
	clientId,
	name,
	openPatternSelectionModal,
	isSelected,
}: QueryPlaceholderProps ) {
	const [ isStartingBlank, setIsStartingBlank ] = useState( false );
	const [ containerWidth, setContainerWidth ] = useState( 0 );

	// Use ResizeObserver to monitor container width.
	const resizeObserverRef = useResizeObserver( ( [ entry ] ) => {
		setContainerWidth( entry.contentRect.width );
	} );

	const SMALL_CONTAINER_BREAKPOINT = 160;

	const isSmallContainer =
		containerWidth > 0 && containerWidth < SMALL_CONTAINER_BREAKPOINT;

	const { blockType, activeBlockVariation } = useSelect(
		( select ) => {
			const { getActiveBlockVariation, getBlockType } =
				select( blocksStore );
			return {
				blockType: getBlockType( name ),
				activeBlockVariation: getActiveBlockVariation(
					name,
					attributes
				),
			};
		},
		[ name, attributes ]
	);
	const hasPatterns = !! useBlockPatterns( clientId, attributes ).length;
	const icon =
		( activeBlockVariation?.icon as { src?: BlockTypeIcon } )?.src ||
		activeBlockVariation?.icon ||
		blockType?.icon?.src;
	const label = activeBlockVariation?.title || blockType?.title;
	const blockProps = useBlockProps( {
		ref: resizeObserverRef,
	} );

	if ( isStartingBlank ) {
		return (
			<QueryVariationPicker
				clientId={ clientId }
				attributes={ attributes }
				icon={ icon }
				label={ label }
			/>
		);
	}
	return (
		<div { ...blockProps }>
			{ isSelected && (
				<QueryToolbar
					clientId={ clientId }
					attributes={ attributes }
					hasInnerBlocks={ false }
				/>
			) }
			<Placeholder
				className="block-editor-media-placeholder wp-block-query__placeholder"
				icon={ ( ! isSmallContainer && icon ) as IconType }
				label={ ( ! isSmallContainer && label ) as string }
				instructions={
					( ! isSmallContainer &&
						__(
							'Choose a pattern for the query loop or start blank.'
						) ) as string
				}
				withIllustration={ isSmallContainer }
			>
				{ !! hasPatterns && ! isSmallContainer && (
					<WCButton
						__next40pxDefaultSize
						variant="primary"
						onClick={ openPatternSelectionModal }
					>
						{ __( 'Choose' ) }
					</WCButton>
				) }

				{ ! isSmallContainer && (
					<WCButton
						__next40pxDefaultSize
						variant="secondary"
						onClick={ () => {
							setIsStartingBlank( true );
						} }
					>
						{ __( 'Start blank' ) }
					</WCButton>
				) }
			</Placeholder>
		</div>
	);
}

function QueryVariationPicker( {
	clientId,
	attributes,
	icon,
	label,
}: QueryVariationPickerProps ) {
	const scopeVariations = useScopedBlockVariations( attributes );
	const { replaceInnerBlocks } = useDispatch( blockEditorStore );
	const blockProps = useBlockProps();
	return (
		<div { ...blockProps }>
			<__experimentalBlockVariationPicker
				icon={ icon as IconType }
				label={ label }
				variations={ scopeVariations }
				onSelect={ ( variation ) => {
					if ( variation!.innerBlocks ) {
						replaceInnerBlocks(
							clientId,
							createBlocksFromInnerBlocksTemplate(
								variation!.innerBlocks as TemplateItem[]
							),
							false
						);
					}
				} }
			/>
		</div>
	);
}
