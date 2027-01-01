import {
	Button as WCButton,
	CheckboxControl as WCCheckboxControl,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { chevronDown, chevronUp } from '@wordpress/icons';
import BlockIcon from '../block-icon';
import { getVariationId, isMatchingVariation } from './utils';
import type {
	BlockTypesChecklistItemProps,
	BlockTypesChecklistProps,
} from './types';

function BlockTypesChecklistItem( {
	blockType,
	isChecked,
	onItemChange,
	variations,
	hiddenVariations,
	onVariationChange,
	search,
}: BlockTypesChecklistItemProps ) {
	const [ isExpanded, setIsExpanded ] = useState( false );
	const matchingVariations = search
		? variations.filter( ( variation ) =>
				isMatchingVariation( variation, search )
			)
		: [];
	const hasMatches = matchingVariations.length > 0;
	const isVariationChecked = ( variation: ( typeof variations )[ number ] ) =>
		isChecked &&
		! hiddenVariations.includes( getVariationId( blockType, variation ) );
	const variationsLabel = sprintf(
		/* translators: %s: block title. */
		__( '%s variations' ),
		blockType.title
	);
	const isAllChecked = isChecked && variations.every( isVariationChecked );

	return (
		<li className="block-editor-block-manager__checklist-item">
			<WCCheckboxControl
				label={ blockType.title }
				checked={ isAllChecked }
				indeterminate={ isChecked && ! isAllChecked }
				onChange={ ( nextIsChecked ) =>
					onItemChange( blockType, nextIsChecked )
				}
			/>
			{ /* Variations that match the search are always shown. */ }
			{ variations.length > 0 && ! hasMatches && (
				<WCButton
					className="block-editor-block-manager__variations-toggle"
					size="small"
					icon={ isExpanded ? chevronUp : chevronDown }
					label={ variationsLabel }
					aria-expanded={ isExpanded }
					onClick={ () => setIsExpanded( ! isExpanded ) }
				/>
			) }
			<BlockIcon icon={ blockType.icon } />
			{ ( isExpanded || hasMatches ) && (
				<ul
					className="block-editor-block-manager__variations"
					aria-label={ variationsLabel }
				>
					{ ( hasMatches ? matchingVariations : variations ).map(
						( variation ) => (
							<li
								key={ variation.name }
								className="block-editor-block-manager__checklist-item"
							>
								<WCCheckboxControl
									label={ variation.title }
									checked={ isVariationChecked( variation ) }
									onChange={ ( nextIsChecked ) =>
										onVariationChange(
											blockType,
											variation,
											nextIsChecked
										)
									}
								/>
								<BlockIcon
									icon={ variation.icon || blockType.icon }
								/>
							</li>
						)
					) }
				</ul>
			) }
		</li>
	);
}

function BlockTypesChecklist( {
	blockTypes,
	value,
	getVariations,
	...props
}: BlockTypesChecklistProps ) {
	return (
		<ul className="block-editor-block-manager__checklist">
			{ blockTypes.map( ( blockType ) => (
				<BlockTypesChecklistItem
					key={ blockType.name }
					blockType={ blockType }
					isChecked={ value.includes( blockType.name ) }
					variations={ getVariations( blockType ) }
					{ ...props }
				/>
			) ) }
		</ul>
	);
}

export default BlockTypesChecklist;
