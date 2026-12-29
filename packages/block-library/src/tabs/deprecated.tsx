import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';
import type { Block, BlockDeprecation } from '@wordpress/blocks';
import type { TabsAttributes } from './types';

type V1TabsAttributes = TabsAttributes & {
	activeTabIndex?: number;
};

/**
 * Marks the tab panel at the given index as the default tab, unless a tab
 * panel is already marked.
 *
 * @param innerBlocks The inner blocks of the tabs block.
 * @param index       The index of the default tab.
 * @return The inner blocks, with the default tab panel marked.
 */
function markDefaultTabPanel( innerBlocks: Block[], index: number ): Block[] {
	return innerBlocks.map( ( block ) => {
		if ( block.name !== 'core/tab-panels' ) {
			return block;
		}

		// A tab panel already marked wins, as on the server.
		if (
			block.innerBlocks.some(
				( tabPanel ) => tabPanel.attributes?.isDefault === true
			)
		) {
			return block;
		}

		return {
			...block,
			innerBlocks: block.innerBlocks.map( ( tabPanel, tabIndex ) =>
				tabIndex === index
					? {
							...tabPanel,
							attributes: {
								...tabPanel.attributes,
								isDefault: true,
							},
						}
					: tabPanel
			),
		};
	} );
}

// v1: Move `activeTabIndex` from the tabs block to `isDefault` on its tab panel.
const v1: BlockDeprecation< TabsAttributes, V1TabsAttributes > = {
	apiVersion: 3,
	attributes: {
		activeTabIndex: {
			type: 'number',
			default: 0,
		},
		editorActiveTabIndex: {
			type: 'number',
			role: 'local',
		},
	},
	supports: {
		align: true,
		anchor: true,
		background: {
			backgroundImage: true,
			backgroundSize: true,
			gradient: true,
			__experimentalDefaultControls: {
				backgroundImage: true,
			},
		},
		color: {
			text: true,
			background: true,
			heading: true,
			button: true,
			link: true,
			__experimentalDefaultControls: {
				text: true,
				background: true,
			},
		},
		__experimentalBorder: {
			color: true,
			radius: true,
			style: true,
			width: true,
		},
		layout: {
			allowEditing: false,
		},
		html: false,
		interactivity: true,
		spacing: {
			blockGap: true,
			margin: true,
			padding: true,
		},
		dimensions: {
			minWidth: true,
		},
		shadow: true,
		typography: {
			fontSize: true,
			lineHeight: true,
			__experimentalFontFamily: true,
			__experimentalFontWeight: true,
			__experimentalFontStyle: true,
			__experimentalTextTransform: true,
			__experimentalLetterSpacing: true,
		},
	},
	// The markup is unchanged, so check the attribute instead.
	isEligible( { activeTabIndex } ) {
		return activeTabIndex !== undefined;
	},
	migrate( { activeTabIndex, ...attributes }, innerBlocks ) {
		return [
			attributes,
			Number.isInteger( activeTabIndex )
				? markDefaultTabPanel( innerBlocks, activeTabIndex! )
				: innerBlocks,
		];
	},
	save() {
		const blockProps = useBlockProps.save();
		const innerBlocksProps = useInnerBlocksProps.save( blockProps );

		return <div { ...innerBlocksProps } />;
	},
};

export default [ v1 ];
