import clsx from 'clsx';
import type {
	BlockDeprecation,
	BlockSaveProps,
	BlockSupports,
} from '@wordpress/blocks';
import { InnerBlocks, useBlockProps } from '@wordpress/block-editor';
import type { ButtonsAttributes, ButtonsDeprecatedAttributes } from './types';

/**
 * @param attributes Block's attributes.
 */
const migrateWithLayout = (
	attributes: ButtonsDeprecatedAttributes
): ButtonsAttributes => {
	if ( !! attributes.layout ) {
		return attributes;
	}

	const { contentJustification, orientation, ...updatedAttributes } =
		attributes;

	if ( contentJustification || orientation ) {
		Object.assign( updatedAttributes, {
			layout: {
				type: 'flex',
				...( contentJustification && {
					justifyContent: contentJustification,
				} ),
				...( orientation && { orientation } ),
			},
		} );
	}

	return updatedAttributes;
};

const deprecated: BlockDeprecation< ButtonsAttributes >[] = [
	{
		attributes: {
			contentJustification: {
				type: 'string',
			},
			orientation: {
				type: 'string',
				default: 'horizontal',
			},
		},
		supports: {
			anchor: true,
			align: [ 'wide', 'full' ],
			__experimentalExposeControlsToChildren: true,
			spacing: {
				blockGap: true,
				margin: [ 'top', 'bottom' ],
				__experimentalDefaultControls: {
					blockGap: true,
				},
			},
		} as BlockSupports,
		isEligible: ( {
			contentJustification,
			orientation,
		}: ButtonsDeprecatedAttributes ) =>
			!! contentJustification || !! orientation,
		migrate: migrateWithLayout,
		save( {
			attributes: { contentJustification, orientation },
		}: BlockSaveProps< ButtonsDeprecatedAttributes > ) {
			return (
				<div
					{ ...useBlockProps.save( {
						className: clsx( {
							[ `is-content-justification-${ contentJustification }` ]:
								contentJustification,
							'is-vertical': orientation === 'vertical',
						} ),
					} ) }
				>
					<InnerBlocks.Content />
				</div>
			);
		},
	},
	// @ts-expect-error Deprecation omits `attributes`.
	{
		supports: {
			align: [ 'center', 'left', 'right' ],
			anchor: true,
		} as BlockSupports,
		save() {
			return (
				<div>
					<InnerBlocks.Content />
				</div>
			);
		},
		isEligible( { align }: ButtonsDeprecatedAttributes ) {
			return !! align && [ 'center', 'left', 'right' ].includes( align );
		},
		migrate( attributes: ButtonsDeprecatedAttributes ) {
			return migrateWithLayout( {
				...attributes,
				align: undefined,
				// Floating Buttons blocks shouldn't have been supported in the
				// first place. Most users using them probably expected them to
				// act like content justification controls, so these blocks are
				// migrated to use content justification.
				// As for center-aligned Buttons blocks, the content justification
				// equivalent will create an identical end result in most cases.
				contentJustification: attributes.align,
			} );
		},
	},
];

export default deprecated;
