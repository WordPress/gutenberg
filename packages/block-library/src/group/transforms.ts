import { createBlock, cloneSanitizedBlock } from '@wordpress/blocks';
import type { Block, BlockType } from '@wordpress/blocks';
import type { GroupAttributes } from './types';

interface GroupLayout {
	type?: string;
	isManualPlacement?: boolean;
	columnCount?: number;
	minimumColumnWidth?: string;
	rowCount?: number;
	[ key: string ]: unknown;
}

function getLayout( attributes: Record< string, unknown > ): GroupLayout {
	const { layout } = attributes;
	return layout && typeof layout === 'object' && ! Array.isArray( layout )
		? ( layout as GroupLayout )
		: {};
}

function getColumnCount( layout: GroupLayout ): number | undefined {
	return typeof layout.columnCount === 'number' &&
		Number.isInteger( layout.columnCount ) &&
		layout.columnCount > 0
		? layout.columnCount
		: undefined;
}

function getMinimumColumnWidth( layout: GroupLayout ): string | undefined {
	return typeof layout.minimumColumnWidth === 'string' &&
		layout.minimumColumnWidth
		? layout.minimumColumnWidth
		: undefined;
}

const canvasTransform = {
	type: 'block' as const,
	blocks: [ 'core/group' ],
	variationName: 'group-canvas',
	isMatch: ( attributes: Record< string, unknown > ) => {
		const layout = getLayout( attributes );
		return (
			!! window.__experimentalEnableGridInteractivity &&
			layout.type === 'grid' &&
			! layout.isManualPlacement
		);
	},
	transform: (
		attributes: Record< string, unknown >,
		innerBlocks: Block[]
	) => {
		const layout = getLayout( attributes );
		const columnCount = getColumnCount( layout ) ?? 3;
		const minimumColumnWidth = getMinimumColumnWidth( layout );

		return createBlock(
			'core/group',
			{
				...attributes,
				layout: {
					type: 'grid',
					isManualPlacement: true,
					columnCount,
					rowCount: 3,
					...( minimumColumnWidth && { minimumColumnWidth } ),
				},
			},
			innerBlocks
		);
	},
};

const gridTransform = {
	type: 'block' as const,
	blocks: [ 'core/group' ],
	variationName: 'group-grid',
	isMatch: ( attributes: Record< string, unknown > ) => {
		const layout = getLayout( attributes );
		return (
			!! window.__experimentalEnableGridInteractivity &&
			layout.type === 'grid' &&
			!! layout.isManualPlacement
		);
	},
	transform: (
		attributes: Record< string, unknown >,
		innerBlocks: Block[]
	) => {
		const layout = getLayout( attributes );
		const columnCount = getColumnCount( layout );
		const minimumColumnWidth = getMinimumColumnWidth( layout );

		return createBlock(
			'core/group',
			{
				...attributes,
				layout: {
					type: 'grid',
					...( columnCount && { columnCount } ),
					...( minimumColumnWidth && { minimumColumnWidth } ),
				},
			},
			innerBlocks
		);
	},
};

const transforms = {
	from: [
		{
			type: 'block' as const,
			isMultiBlock: true,
			blocks: [ '*' ],
			__experimentalConvert( blocks: Block[] ) {
				const alignments = [ 'wide', 'full' ];

				// Determine the widest setting of all the blocks to be grouped
				const widestAlignment = blocks.reduce< string | undefined >(
					( accumulator, block ) => {
						const { align } = block.attributes as {
							align?: string;
						};
						return alignments.indexOf( align || '' ) >
							alignments.indexOf( accumulator || '' )
							? align
							: accumulator;
					},
					undefined
				);

				// Clone the Blocks to be Grouped
				// Failing to create new block references causes the original blocks
				// to be replaced in the switchToBlockType call thereby meaning they
				// are removed both from their original location and within the
				// new group block.
				const groupInnerBlocks = blocks.map( ( block ) =>
					cloneSanitizedBlock( block )
				);

				return createBlock(
					'core/group',
					{
						align: widestAlignment,
						layout: { type: 'constrained' },
					},
					groupInnerBlocks
				);
			},
		},
	],
	to: [ canvasTransform, gridTransform ],
} as unknown as BlockType< GroupAttributes >[ 'transforms' ];

export default transforms;
