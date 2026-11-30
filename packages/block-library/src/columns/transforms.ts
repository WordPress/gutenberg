import {
	cloneSanitizedBlock,
	createBlock,
	createBlocksFromInnerBlocksTemplate,
	getBlockType,
} from '@wordpress/blocks';
import type { Block, BlockType } from '@wordpress/blocks';
import type { ColumnsAttributes } from './types';

interface GroupLayoutAttributes {
	type?: string;
	columnCount?: number;
	verticalAlignment?: string;
	orientation?: string;
}

interface GroupBlockAttributes extends Record< string, unknown > {
	layout?: GroupLayoutAttributes;
}

interface MediaTextBlockAttributes extends Record< string, unknown > {
	align?: string;
	backgroundColor?: string;
	textColor?: string;
	style?: Record< string, unknown >;
	mediaAlt?: string;
	mediaId?: number;
	mediaPosition?: string;
	mediaSizeSlug?: string;
	mediaType?: string;
	mediaUrl?: string;
	mediaWidth: number;
	verticalAlignment?: string;
	href?: string;
	linkClass?: string;
	linkDestination?: string;
	linkTarget?: string;
	rel?: string;
}

const MAXIMUM_SELECTED_BLOCKS = 6;
const COLUMN_VERTICAL_ALIGNMENTS = [ 'top', 'center', 'bottom' ];
const ROW_VERTICAL_ALIGNMENTS = [ ...COLUMN_VERTICAL_ALIGNMENTS, 'stretch' ];
const FLEX_SIZE_LAYOUT_VALUES = [ 'fixed', 'fixedNoShrink' ];
const DEFAULT_COLUMN_LAYOUT = { type: 'default' };

const getObjectValue = ( value: unknown ): Record< string, unknown > =>
	value && typeof value === 'object' && ! Array.isArray( value )
		? ( value as Record< string, unknown > )
		: {};

const getGroupAttributes = (
	attributes: unknown
): Record< string, unknown > => {
	const groupAttributeDefinitions = getBlockType( 'core/group' )?.attributes;
	if ( ! groupAttributeDefinitions ) {
		return {};
	}
	const normalizedAttributes = getObjectValue( attributes );

	return Object.fromEntries(
		Object.entries( normalizedAttributes ).filter( ( [ name ] ) =>
			Object.hasOwn( groupAttributeDefinitions, name )
		)
	);
};

const getColumnWidth = ( width: unknown ): string | undefined => {
	if ( Number.isFinite( width ) ) {
		return `${ width }%`;
	}
	if ( typeof width === 'string' && /\d/.test( width ) ) {
		return width;
	}
	return undefined;
};

const getColumnBlocksFromGrid = (
	innerBlocks: Block[],
	columnCount: number
) => {
	const columnWidth = +( 100 / columnCount ).toFixed( 2 );
	const innerBlocksTemplate = Array.from(
		{ length: columnCount },
		( _, columnIndex ) => [
			'core/column',
			{ width: `${ columnWidth }%` },
			innerBlocks.filter(
				( _innerBlock, blockIndex ) =>
					blockIndex % columnCount === columnIndex
			),
		]
	);

	return createBlocksFromInnerBlocksTemplate(
		innerBlocksTemplate as Parameters<
			typeof createBlocksFromInnerBlocksTemplate
		>[ 0 ]
	);
};

const getColumnBlocksFromRow = ( innerBlocks: Block[] ) =>
	innerBlocks.map( ( innerBlock ) => {
		const style = getObjectValue( innerBlock?.attributes?.style );
		const { selfStretch, flexSize, ...remainingLayout } = getObjectValue(
			style.layout
		);
		const columnWidth = FLEX_SIZE_LAYOUT_VALUES.includes(
			selfStretch as string
		)
			? getColumnWidth( flexSize )
			: undefined;

		const updatedStyle: Record< string, unknown > = { ...style };
		if ( Object.keys( remainingLayout ).length ) {
			updatedStyle.layout = remainingLayout;
		} else {
			delete updatedStyle.layout;
		}
		const columnInnerBlock = cloneSanitizedBlock( innerBlock, {
			style: Object.keys( updatedStyle ).length
				? updatedStyle
				: undefined,
		} );

		return createBlock(
			'core/column',
			columnWidth ? { width: columnWidth } : {},
			[ columnInnerBlock ]
		);
	} );

const getGridInnerBlocks = ( innerBlocks: Block[] ) =>
	innerBlocks.flatMap( ( column ) => {
		const columnInnerBlocks = column.innerBlocks || [];
		const {
			layout: layoutAttribute,
			style: styleAttribute,
			...groupAttributes
		} = getGroupAttributes( column?.attributes );
		const columnStyle = getObjectValue( styleAttribute );
		const columnLayout = getObjectValue( layoutAttribute );
		const hasGroupAttributes = Object.keys( groupAttributes ).length > 0;
		const hasColumnStyle = Object.keys( columnStyle ).length > 0;
		const hasColumnLayout = Object.keys( columnLayout ).length > 0;
		if (
			columnInnerBlocks.length > 1 ||
			hasGroupAttributes ||
			hasColumnStyle ||
			hasColumnLayout
		) {
			return [
				createBlock(
					'core/group',
					{
						...groupAttributes,
						layout: hasColumnLayout
							? columnLayout
							: DEFAULT_COLUMN_LAYOUT,
						...( hasColumnStyle && {
							style: columnStyle,
						} ),
					},
					columnInnerBlocks
				),
			];
		}
		return columnInnerBlocks;
	} );

const getRowInnerBlocks = ( innerBlocks: Block[] ) => {
	const columnWidths = innerBlocks.map( ( column ) => {
		return getColumnWidth( column?.attributes?.width );
	} );
	const allColumnWidthsUnavailable = columnWidths.every(
		( columnWidth ) => ! columnWidth
	);
	const equalColumnWidth = innerBlocks.length
		? `${ +( 100 / innerBlocks.length ).toFixed( 2 ) }%`
		: undefined;

	return innerBlocks.map( ( column, index ) => {
		const columnInnerBlocks = Array.isArray( column?.innerBlocks )
			? column.innerBlocks
			: [];
		const columnWidth =
			columnWidths[ index ] ||
			( allColumnWidthsUnavailable ? equalColumnWidth : undefined );
		const childLayout = columnWidth
			? { selfStretch: 'fixed', flexSize: columnWidth }
			: { selfStretch: 'fill' };
		const {
			layout: layoutAttribute,
			style: styleAttribute,
			...groupAttributes
		} = getGroupAttributes( column?.attributes );
		const columnStyle = getObjectValue( styleAttribute );
		const columnLayout = getObjectValue( layoutAttribute );
		const hasGroupAttributes = Object.keys( groupAttributes ).length > 0;
		const hasColumnStyle = Object.keys( columnStyle ).length > 0;
		const hasColumnLayout = Object.keys( columnLayout ).length > 0;

		if (
			columnInnerBlocks.length === 1 &&
			! hasGroupAttributes &&
			! hasColumnStyle &&
			! hasColumnLayout
		) {
			const innerBlock = columnInnerBlocks[ 0 ];
			const style = getObjectValue( innerBlock.attributes?.style );
			const layout = getObjectValue( style.layout );
			const updatedLayout = { ...layout, ...childLayout };
			if ( ! columnWidth ) {
				delete updatedLayout.flexSize;
			}

			return cloneSanitizedBlock( innerBlock, {
				style: {
					...style,
					layout: updatedLayout,
				},
			} );
		}

		return createBlock(
			'core/group',
			{
				...groupAttributes,
				layout: hasColumnLayout ? columnLayout : DEFAULT_COLUMN_LAYOUT,
				style: {
					...columnStyle,
					layout: {
						...getObjectValue( columnStyle.layout ),
						...childLayout,
					},
				},
			},
			columnInnerBlocks
		);
	} );
};

const transforms = {
	from: [
		{
			type: 'block' as const,
			blocks: [ 'core/group' ],
			priority: 1,
			transform: (
				attributes: GroupBlockAttributes,
				innerBlocks: Block[]
			) => {
				const { layout, ...rest } = attributes;
				const { columnCount } = layout!;

				return createBlock(
					'core/columns',
					rest,
					getColumnBlocksFromGrid( innerBlocks, columnCount! )
				);
			},
			isMatch: ( { layout }: GroupBlockAttributes ) =>
				layout?.type === 'grid' &&
				Number.isInteger( layout?.columnCount ) &&
				layout!.columnCount! > 0,
		},
		{
			type: 'block' as const,
			blocks: [ 'core/group' ],
			priority: 1,
			transform: (
				attributes: GroupBlockAttributes,
				innerBlocks: Block[]
			) => {
				const { layout, ...rest } = attributes;
				const verticalAlignment = COLUMN_VERTICAL_ALIGNMENTS.includes(
					layout?.verticalAlignment as string
				)
					? layout!.verticalAlignment
					: undefined;

				return createBlock(
					'core/columns',
					{ ...rest, verticalAlignment },
					getColumnBlocksFromRow( innerBlocks )
				);
			},
			isMatch: ( { layout }: GroupBlockAttributes ) =>
				layout?.type === 'flex' && layout?.orientation !== 'vertical',
		},
		{
			type: 'block' as const,
			isMultiBlock: true,
			blocks: [ '*' ],
			__experimentalConvert: ( blocks: Block[] ) => {
				const columnWidth = +( 100 / blocks.length ).toFixed( 2 );
				const innerBlocksTemplate = blocks.map(
					( { name, attributes, innerBlocks, innerContent } ) => [
						'core/column',
						{ width: `${ columnWidth }%` },
						[
							[
								name,
								{ ...attributes },
								innerBlocks,
								innerContent,
							],
						],
					]
				);
				return createBlock(
					'core/columns',
					{},
					createBlocksFromInnerBlocksTemplate(
						innerBlocksTemplate as Parameters<
							typeof createBlocksFromInnerBlocksTemplate
						>[ 0 ]
					)
				);
			},
			isMatch: (
				{ length: selectedBlocksLength }: Record< string, unknown >[],
				blocks: Block[]
			) => {
				// If a user is trying to transform a single Columns block, skip
				// the transformation. Enabling this functiontionality creates
				// nested Columns blocks resulting in an unintuitive user experience.
				// Multiple Columns blocks can still be transformed.
				if (
					blocks.length === 1 &&
					blocks[ 0 ].name === 'core/columns'
				) {
					return false;
				}

				return (
					selectedBlocksLength &&
					selectedBlocksLength <= MAXIMUM_SELECTED_BLOCKS
				);
			},
		},
		{
			type: 'block' as const,
			blocks: [ 'core/media-text' ],
			priority: 1,
			transform: (
				attributes: MediaTextBlockAttributes,
				innerBlocks: Block[]
			) => {
				const {
					align,
					backgroundColor,
					textColor,
					style,
					mediaAlt: alt,
					mediaId: id,
					mediaPosition,
					mediaSizeSlug: sizeSlug,
					mediaType,
					mediaUrl: url,
					mediaWidth,
					verticalAlignment,
				} = attributes;
				let media;
				if ( mediaType === 'image' || ! mediaType ) {
					const imageAttrs = { id, alt, url, sizeSlug };
					const linkAttrs = {
						href: attributes.href,
						linkClass: attributes.linkClass,
						linkDestination: attributes.linkDestination,
						linkTarget: attributes.linkTarget,
						rel: attributes.rel,
					};
					media = [ 'core/image', { ...imageAttrs, ...linkAttrs } ];
				} else {
					media = [ 'core/video', { id, src: url } ];
				}
				const innerBlocksTemplate = [
					[ 'core/column', { width: `${ mediaWidth }%` }, [ media ] ],
					[
						'core/column',
						{ width: `${ 100 - mediaWidth }%` },
						innerBlocks,
					],
				];
				if ( mediaPosition === 'right' ) {
					innerBlocksTemplate.reverse();
				}
				return createBlock(
					'core/columns',
					{
						align,
						backgroundColor,
						textColor,
						style,
						verticalAlignment,
					},
					createBlocksFromInnerBlocksTemplate(
						innerBlocksTemplate as Parameters<
							typeof createBlocksFromInnerBlocksTemplate
						>[ 0 ]
					)
				);
			},
		},
	],
	to: [
		{
			type: 'block' as const,
			blocks: [ 'core/group' ],
			variationName: 'group-row',
			transform: (
				attributes: ColumnsAttributes,
				innerBlocks: Block[]
			) => {
				const { verticalAlignment } = attributes;
				const rowVerticalAlignment = ROW_VERTICAL_ALIGNMENTS.includes(
					verticalAlignment as string
				)
					? verticalAlignment
					: 'stretch';
				return createBlock(
					'core/group',
					{
						...attributes,
						isStackedOnMobile: undefined,
						verticalAlignment: undefined,
						layout: {
							type: 'flex',
							flexWrap: 'nowrap',
							verticalAlignment: rowVerticalAlignment,
						},
					},
					getRowInnerBlocks( innerBlocks )
				);
			},
		},
		{
			type: 'block' as const,
			blocks: [ 'core/group' ],
			variationName: 'group-grid',
			transform: (
				attributes: ColumnsAttributes,
				innerBlocks: Block[]
			) => {
				const columnCount = innerBlocks.length;
				return createBlock(
					'core/group',
					{
						...attributes,
						isStackedOnMobile: undefined,
						verticalAlignment: undefined,
						layout: {
							type: 'grid',
							...( columnCount && { columnCount } ),
						},
					},
					getGridInnerBlocks( innerBlocks )
				);
			},
		},
	],
	ungroup: ( _attributes: ColumnsAttributes, innerBlocks: Block[] ) =>
		innerBlocks.flatMap( ( innerBlock ) => innerBlock.innerBlocks ),
} as unknown as BlockType< ColumnsAttributes >[ 'transforms' ];

export default transforms;
