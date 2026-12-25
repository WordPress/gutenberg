import type { BlockDeprecation } from '@wordpress/blocks';
import type { SearchAttributes } from './types';

type SearchAttributesV1 = SearchAttributes & {
	width?: number;
	widthUnit?: string;
};

/**
 * The search block stored its width as a number plus a separate unit
 * (`width: 50`, `widthUnit: '%'`) before adopting the `dimensions.width` block
 * support. Move both into the single CSS length the support expects, unless a
 * block support width is already set.
 *
 * A width with no unit, or a unit with no width, never rendered anything. Both
 * are dropped rather than guessed at, which leaves the block looking exactly as
 * it did while clearing the dead attribute.
 *
 * @param attributes Block attributes.
 *
 * @return Block attributes with the width moved under `style`.
 */
const migrateWidth = ( attributes: SearchAttributesV1 ): SearchAttributes => {
	const { width, widthUnit, ...otherAttributes } = attributes;

	// A block that already carries a block support width keeps it. The server
	// reads `style.dimensions.width` before the legacy attributes, and counts
	// it as answered on the same terms, a non-empty string, so that a value it
	// would ignore does not silently drop the legacy pair the front end is
	// still rendering from. Returning without a width drops that pair anyway,
	// which is the point for the shapes that never rendered.
	const supportWidth = otherAttributes.style?.dimensions?.width;
	const hasSupportWidth =
		typeof supportWidth === 'string' && supportWidth !== '';

	if ( ! width || ! widthUnit || hasSupportWidth ) {
		return otherAttributes;
	}

	return {
		...otherAttributes,
		style: {
			...otherAttributes.style,
			dimensions: {
				...otherAttributes.style?.dimensions,
				width: `${ width }${ widthUnit }`,
			},
		},
	};
};

// The block shape before `dimensions.width` was adopted. `width` and
// `widthUnit` are no longer registered on the current block, but `isEligible`
// receives the raw parsed attributes, so the editor still finds them and moves
// them under `style.dimensions.width` on load. The server reads them as they
// are from content that has not been re-saved yet.
const v1: BlockDeprecation< SearchAttributesV1 > = {
	attributes: {
		label: {
			type: 'string',
			role: 'content',
		},
		showLabel: {
			type: 'boolean',
			default: true,
		},
		placeholder: {
			type: 'string',
			default: '',
			role: 'content',
		},
		width: {
			type: 'number',
		},
		widthUnit: {
			type: 'string',
		},
		buttonText: {
			type: 'string',
			role: 'content',
		},
		buttonPosition: {
			type: 'string',
			default: 'button-outside',
		},
		buttonUseIcon: {
			type: 'boolean',
			default: false,
		},
		query: {
			type: 'object',
			default: {},
		},
		tagName: {
			type: 'string',
			default: '',
		},
	},
	supports: {
		anchor: true,
		align: [ 'left', 'center', 'right' ],
		color: {
			gradients: true,
			__experimentalSkipSerialization: true,
			__experimentalDefaultControls: {
				background: true,
				text: true,
			},
		},
		interactivity: true,
		typography: {
			__experimentalSkipSerialization: true,
			__experimentalSelector:
				'.wp-block-search__label, .wp-block-search__input, .wp-block-search__button',
			fontSize: true,
			lineHeight: true,
			__experimentalFontFamily: true,
			__experimentalFontWeight: true,
			__experimentalFontStyle: true,
			__experimentalTextTransform: true,
			__experimentalTextDecoration: true,
			__experimentalLetterSpacing: true,
			__experimentalDefaultControls: {
				fontSize: true,
			},
		},
		__experimentalBorder: {
			color: true,
			radius: true,
			width: true,
			__experimentalSkipSerialization: true,
			__experimentalDefaultControls: {
				color: true,
				radius: true,
				width: true,
			},
		},
		spacing: {
			margin: true,
		},
		html: false,
	},
	migrate: ( attributes ) => migrateWidth( attributes as SearchAttributesV1 ),
	isEligible( { width, widthUnit } ) {
		// Either attribute on its own is dead weight, so migrate to clear it.
		return width !== undefined || widthUnit !== undefined;
	},
	save: () => null,
};

export default [ v1 ];
