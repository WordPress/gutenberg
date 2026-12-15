import type { BlockDeprecation } from '@wordpress/blocks';
import blockJson from './block.json';
import { createReadOverrideBlocksDeprecation } from '../utils/slot-fills-block';
import type {
	BlockAttributes,
	V1BlockAttributes,
	V2BlockAttributes,
} from './types';

const isObject = ( obj: unknown ): obj is Record< string, unknown > =>
	typeof obj === 'object' && ! Array.isArray( obj ) && obj !== null;

// v2: Migrate to a more condensed version of the 'content' attribute attribute.
const v2: BlockDeprecation< BlockAttributes, V2BlockAttributes > = {
	attributes: {
		ref: {
			type: 'number',
		},
		content: {
			type: 'object',
		},
	},
	supports: {
		customClassName: false,
		html: false,
		inserter: false,
		renaming: false,
	},
	// Force this deprecation to run whenever there's a values sub-property that's an object.
	//
	// This could fail in the future if a block ever has binding to a `values` attribute.
	// Some extra protection is added to ensure `values` is an object, but this only reduces
	// the likelihood, it doesn't solve it completely.
	isEligible( { content }: V2BlockAttributes ) {
		return (
			!! content &&
			Object.keys( content ).every(
				( contentKey ) =>
					!! content[ contentKey ].values &&
					isObject( content[ contentKey ].values )
			)
		);
	},
	/*
	 * Old attribute format:
	 * content: {
	 *     "V98q_x": {
	 * 	   		// The attribute values are now stored as a 'values' sub-property.
	 *         values: { content: 'My content value' },
	 * 	       // ... additional metadata, like the block name can be stored here.
	 *     }
	 * }
	 *
	 * New attribute format:
	 * content: {
	 *     "V98q_x": {
	 *         content: 'My content value',
	 *     }
	 * }
	 */
	migrate( attributes: V2BlockAttributes ) {
		const { content, ...retainedAttributes } = attributes;

		if ( content && Object.keys( content ).length ) {
			const updatedContent: Record< string, unknown > = { ...content };

			for ( const contentKey in content ) {
				updatedContent[ contentKey ] = content[ contentKey ].values;
			}

			return {
				...retainedAttributes,
				content: updatedContent,
			};
		}

		return attributes;
	},
};

// v1: Rename the `overrides` attribute to the `content` attribute.
const v1: BlockDeprecation< BlockAttributes, V1BlockAttributes > = {
	attributes: {
		ref: {
			type: 'number',
		},
		overrides: {
			type: 'object',
		},
	},
	supports: {
		customClassName: false,
		html: false,
		inserter: false,
		renaming: false,
	},
	// Force this deprecation to run whenever there's an `overrides` object.
	isEligible( { overrides }: V1BlockAttributes ) {
		return !! overrides;
	},
	/*
	 * Old attribute format:
	 * overrides: {
	 *     // An key is an id that represents a block.
	 *     // The values are the attribute values of the block.
	 *     "V98q_x": { content: 'My content value' }
	 * }
	 *
	 * New attribute format:
	 * content: {
	 *     "V98q_x": { content: 'My content value' }
	 * }
	 *
	 */
	migrate( attributes: V1BlockAttributes ) {
		const { overrides, ...retainedAttributes } = attributes;

		const content: Record< string, unknown > = {};

		Object.keys( overrides! ).forEach( ( id ) => {
			content[ id ] = overrides![ id ];
		} );

		return {
			...retainedAttributes,
			content,
		};
	},
};

// Reads the Override blocks saved inside the block into its `slots` attribute.
const readOverrideBlocks =
	createReadOverrideBlocksDeprecation< BlockAttributes >( blockJson );

export default [ readOverrideBlocks, v2, v1 ];
