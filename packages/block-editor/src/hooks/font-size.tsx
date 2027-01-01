import { addFilter } from '@wordpress/hooks';
import { hasBlockSupport } from '@wordpress/blocks';
import type { Block, BlockType } from '@wordpress/blocks';
import type { FontSizePreset } from '@wordpress/global-styles-engine';
import TokenList from '@wordpress/token-list';
import { getTypographyFontSizeValue } from '@wordpress/global-styles-engine';
import { getFontSize, getFontSizeClass } from '../components/font-sizes';
import { TYPOGRAPHY_SUPPORT_KEY } from './typography';
import {
	transformStyles,
	shouldSkipSerialization,
	getStylePreset,
} from './utils';
import { useSettings } from '../components/use-settings';
import type { BlockWrapperProps, FontSizeStyle } from './types';

export const FONT_SIZE_SUPPORT_KEY = 'typography.fontSize';

/**
 * Filters registered block settings, extending attributes to include
 * `fontSize` and `fontWeight` attributes.
 *
 * @param settings Original block settings.
 *
 * @return Filtered block settings.
 */
function addAttributes( settings: BlockType ): BlockType {
	if ( ! hasBlockSupport( settings, FONT_SIZE_SUPPORT_KEY ) ) {
		return settings;
	}

	// Allow blocks to specify a default value if needed.
	if ( ! settings.attributes.fontSize ) {
		Object.assign( settings.attributes, {
			fontSize: {
				type: 'string',
			},
		} );
	}

	return settings;
}

/**
 * Override props assigned to save component to inject font size.
 *
 * @param props               Additional props applied to save element.
 * @param blockNameOrType     Block type.
 * @param attributes          Block attributes.
 * @param attributes.fontSize Font size preset slug.
 *
 * @return Filtered props applied to save element.
 */
function addSaveProps(
	props: BlockWrapperProps,
	blockNameOrType: BlockType | string,
	attributes: { fontSize?: string }
): BlockWrapperProps {
	if ( ! hasBlockSupport( blockNameOrType, FONT_SIZE_SUPPORT_KEY ) ) {
		return props;
	}

	if (
		shouldSkipSerialization(
			blockNameOrType,
			TYPOGRAPHY_SUPPORT_KEY,
			'fontSize'
		)
	) {
		return props;
	}

	// Use TokenList to dedupe classes.
	const classes = new TokenList( props.className );
	// Joining an unset class adds nothing.
	classes.add( getFontSizeClass( attributes.fontSize ) as string );
	const newClassName = classes.value;
	props.className = newClassName ? newClassName : undefined;

	return props;
}

function useBlockProps( {
	name,
	fontSize,
	style,
}: {
	name: string;
	fontSize?: string;
	style?: FontSizeStyle;
} ) {
	const [ fontSizes, fluidTypographySettings, layoutSettings ] = useSettings(
		'typography.fontSizes',
		'typography.fluid',
		'layout'
	) as [
		// The settings hold the presets, fluid typography and layout settings.
		FontSizePreset[] | undefined,
		boolean | Record< string, unknown > | undefined,
		Record< string, unknown > | undefined,
	];

	/*
	 * Only add inline styles if the block supports font sizes,
	 * doesn't skip serialization of font sizes,
	 * and has either a custom font size or a preset font size.
	 */
	if (
		! hasBlockSupport( name, FONT_SIZE_SUPPORT_KEY ) ||
		shouldSkipSerialization( name, TYPOGRAPHY_SUPPORT_KEY, 'fontSize' ) ||
		( ! fontSize && ! style?.typography?.fontSize )
	) {
		return;
	}

	fontSize = getStylePreset(
		name,
		'fontSize',
		fontSize,
		style?.typography?.fontSize
	);
	let props: BlockWrapperProps | undefined;

	if ( style?.typography?.fontSize ) {
		props = {
			style: {
				fontSize: getTypographyFontSizeValue(
					// It reads only the preset size.
					{ size: style.typography.fontSize } as FontSizePreset,
					{
						typography: {
							fluid: fluidTypographySettings,
						},
						layout: layoutSettings,
					}
				),
			},
		};
	}

	if ( fontSize ) {
		props = {
			style: {
				fontSize: getFontSize(
					fontSizes,
					fontSize,
					style?.typography?.fontSize
				).size,
			},
		};
	}

	if ( ! props ) {
		return;
	}

	return addSaveProps( props, name, { fontSize } );
}

export default {
	useBlockProps,
	addSaveProps,
	attributeKeys: [ 'fontSize', 'style' ],
	hasSupport( name: string | BlockType ) {
		return hasBlockSupport( name, FONT_SIZE_SUPPORT_KEY );
	},
};

const MIGRATION_PATHS = {
	fontSize: [ [ 'fontSize' ], [ 'style', 'typography', 'fontSize' ] ],
};

function addTransforms(
	result: Block,
	source: Block[],
	index: number,
	results: Block[]
) {
	const destinationBlockType = result.name;
	const activeSupports = {
		fontSize: hasBlockSupport(
			destinationBlockType,
			FONT_SIZE_SUPPORT_KEY
		),
	};
	return transformStyles(
		activeSupports,
		MIGRATION_PATHS,
		result,
		source,
		index,
		results
	);
}

addFilter(
	'blocks.registerBlockType',
	'core/font/addAttribute',
	addAttributes
);

addFilter(
	'blocks.switchToBlockType.transformedBlock',
	'core/font-size/addTransforms',
	addTransforms
);
