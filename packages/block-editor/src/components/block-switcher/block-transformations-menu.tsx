import { __ } from '@wordpress/i18n';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';
import {
	getBlockMenuDefaultClassName,
	switchToBlockType,
} from '@wordpress/blocks';
import { useState, useMemo } from '@wordpress/element';
import BlockIcon from '../block-icon';
import PreviewBlockPopover from './preview-block-popover';
import BlockVariationTransformations from './block-variation-transformations';
import type { InserterItem } from '../../store/types';
import type {
	BlockTransformationItemProps,
	BlockTransformationsMenuProps,
	GroupedTransforms,
	RestTransformationItemsProps,
} from './types';

/**
 * Helper hook to group transformations to display them in a specific order in the UI.
 * For now we group only priority content driven transformations(ex. paragraph -> heading).
 *
 * Later on we could also group 'layout' transformations(ex. paragraph -> group) and
 * display them in different sections.
 *
 * @param possibleBlockTransformations The available block transformations.
 * @return The grouped block transformations.
 */
function useGroupedTransforms(
	possibleBlockTransformations: InserterItem[]
): GroupedTransforms {
	const priorityContentTransformationBlocks: Record< string, number > = {
		'core/paragraph': 1,
		'core/heading': 2,
		'core/list': 3,
		'core/quote': 4,
	};
	const transformations = useMemo( () => {
		const priorityTextTransformsNames = Object.keys(
			priorityContentTransformationBlocks
		);
		const groupedPossibleTransforms =
			possibleBlockTransformations.reduce< GroupedTransforms >(
				( accumulator, item ) => {
					const { name } = item;
					if ( priorityTextTransformsNames.includes( name ) ) {
						accumulator.priorityTextTransformations.push( item );
					} else {
						accumulator.restTransformations.push( item );
					}
					return accumulator;
				},
				{ priorityTextTransformations: [], restTransformations: [] }
			);
		/**
		 * If there is only one priority text transformation and it's a Quote,
		 * is should move to the rest transformations. This is because Quote can
		 * be a container for any block type, so in multi-block selection it will
		 * always be suggested, even for non-text blocks.
		 */
		if (
			groupedPossibleTransforms.priorityTextTransformations.length ===
				1 &&
			groupedPossibleTransforms.priorityTextTransformations[ 0 ].name ===
				'core/quote'
		) {
			// The single priority transformation is the Quote.
			const singleQuote =
				groupedPossibleTransforms.priorityTextTransformations.pop()!;
			groupedPossibleTransforms.restTransformations.push( singleQuote );
		}
		return groupedPossibleTransforms;
	}, [ possibleBlockTransformations ] );

	// Order the priority text transformations.
	transformations.priorityTextTransformations.sort(
		( { name: currentName }, { name: nextName } ) => {
			return priorityContentTransformationBlocks[ currentName ] <
				priorityContentTransformationBlocks[ nextName ]
				? -1
				: 1;
		}
	);
	return transformations;
}

const BlockTransformationsMenu = ( {
	className,
	possibleBlockTransformations,
	possibleBlockVariationTransformations,
	onSelect,
	onSelectVariation,
	blocks,
	suppressPreview = false,
	onSubmenuOpenChange,
}: BlockTransformationsMenuProps ) => {
	const [ hoveredTransformItem, setHoveredTransformItem ] =
		useState< InserterItem | null >();
	const [ hoveredSubmenuTransformItem, setHoveredSubmenuTransformItem ] =
		useState< InserterItem | null >();

	const { priorityTextTransformations, restTransformations } =
		useGroupedTransforms( possibleBlockTransformations );
	// We have to check if both content transformations(priority and rest) are set in order to move remaining transforms into a submenu.
	const hasBothContentTransformations =
		priorityTextTransformations.length > 0 &&
		restTransformations.length > 0;
	const handleSubmenuOpenChange = ( isOpen: boolean ) => {
		if ( ! isOpen ) {
			setHoveredSubmenuTransformItem( null );
		} else {
			setHoveredTransformItem( null );
		}
		onSubmenuOpenChange?.( isOpen );
	};

	return (
		<Menu.Group className={ className }>
			<Menu.GroupLabel>{ __( 'Transform to' ) }</Menu.GroupLabel>
			{ ! suppressPreview && hoveredTransformItem && (
				<PreviewBlockPopover
					blocks={ switchToBlockType(
						blocks,
						hoveredTransformItem.name,
						hoveredTransformItem.variationName
					)! }
				/>
			) }
			{ !! possibleBlockVariationTransformations?.length && (
				<BlockVariationTransformations
					transformations={ possibleBlockVariationTransformations }
					blocks={ blocks }
					onSelect={ onSelectVariation }
					suppressPreview={ suppressPreview }
				/>
			) }
			{ priorityTextTransformations.map( ( item ) => (
				<BlockTransformationItem
					key={ item.id || item.name }
					item={ item }
					onSelect={ onSelect }
					setHoveredTransformItem={ setHoveredTransformItem }
				/>
			) ) }
			{ ! hasBothContentTransformations &&
				!! restTransformations.length && (
					<RestTransformationItems
						restTransformations={ restTransformations }
						onSelect={ onSelect }
						setHoveredTransformItem={ setHoveredTransformItem }
					/>
				) }
			{ hasBothContentTransformations && (
				<Menu.SubmenuRoot onOpenChange={ handleSubmenuOpenChange }>
					<Menu.SubmenuTrigger>
						<Menu.ItemLabel>{ __( 'More…' ) }</Menu.ItemLabel>
					</Menu.SubmenuTrigger>
					<Menu.Popup className={ className }>
						{ hoveredSubmenuTransformItem && (
							<PreviewBlockPopover
								blocks={ switchToBlockType(
									blocks,
									hoveredSubmenuTransformItem.name,
									hoveredSubmenuTransformItem.variationName
								)! }
							/>
						) }
						<RestTransformationItems
							restTransformations={ restTransformations }
							onSelect={ onSelect }
							setHoveredTransformItem={
								setHoveredSubmenuTransformItem
							}
						/>
					</Menu.Popup>
				</Menu.SubmenuRoot>
			) }
		</Menu.Group>
	);
};

function RestTransformationItems( {
	restTransformations,
	onSelect,
	setHoveredTransformItem,
}: RestTransformationItemsProps ) {
	return restTransformations.map( ( item ) => (
		<BlockTransformationItem
			key={ item.id || item.name }
			item={ item }
			onSelect={ onSelect }
			setHoveredTransformItem={ setHoveredTransformItem }
		/>
	) );
}

function BlockTransformationItem( {
	item,
	onSelect,
	setHoveredTransformItem,
}: BlockTransformationItemProps ) {
	const { name, icon, title, isDisabled } = item;
	return (
		<Menu.Item
			className={ getBlockMenuDefaultClassName( name ) }
			onClick={ () => onSelect( name, item.variationName ) }
			disabled={ isDisabled }
			prefix={ <BlockIcon icon={ icon } showColors /> }
			onMouseLeave={ () => setHoveredTransformItem( null ) }
			onMouseEnter={ () => setHoveredTransformItem( item ) }
			onFocus={ () => setHoveredTransformItem( item ) }
			onBlur={ () => setHoveredTransformItem( null ) }
		>
			<Menu.ItemLabel>{ title }</Menu.ItemLabel>
		</Menu.Item>
	);
}

export default BlockTransformationsMenu;
