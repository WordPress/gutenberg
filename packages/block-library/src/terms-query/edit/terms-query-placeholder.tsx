import { useSelect, useDispatch } from '@wordpress/data';
import {
	createBlocksFromInnerBlocksTemplate,
	store as blocksStore,
} from '@wordpress/blocks';
import type { BlockTypeIcon, TemplateItem } from '@wordpress/blocks';
import type { IconType } from '@wordpress/components';
import {
	store as blockEditorStore,
	__experimentalBlockVariationPicker,
	useBlockProps,
} from '@wordpress/block-editor';
import type { TermsQueryEditProps } from '../types';

export default function TermsQueryPlaceholder( {
	attributes,
	clientId,
	name,
}: TermsQueryEditProps ) {
	const { blockType, activeBlockVariation, scopeVariations } = useSelect(
		( select ) => {
			const {
				getActiveBlockVariation,
				getBlockType,
				getBlockVariations,
			} = select( blocksStore );
			return {
				blockType: getBlockType( name ),
				activeBlockVariation: getActiveBlockVariation(
					name,
					attributes
				),
				scopeVariations: getBlockVariations( name, 'block' ),
			};
		},
		[ name, attributes ]
	);
	const icon =
		( activeBlockVariation?.icon as { src?: BlockTypeIcon } )?.src ||
		activeBlockVariation?.icon ||
		blockType?.icon?.src;
	const label = activeBlockVariation?.title || blockType?.title;
	const { replaceInnerBlocks } = useDispatch( blockEditorStore );
	const blockProps = useBlockProps();
	return (
		<div { ...blockProps }>
			<__experimentalBlockVariationPicker
				icon={ icon as IconType }
				label={ label }
				variations={ scopeVariations! }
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
