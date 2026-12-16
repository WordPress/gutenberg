import type { BlockDeprecation } from '@wordpress/blocks';
import { InnerBlocks, useBlockProps } from '@wordpress/block-editor';
import type { QueryPaginationAttributes } from './types';

const v1: BlockDeprecation< QueryPaginationAttributes > = {
	attributes: {
		paginationArrow: {
			type: 'string',
			default: 'none',
		},
	},
	supports: {
		align: true,
		reusable: false,
		html: false,
		color: {
			gradients: true,
			link: true,
		},
		__experimentalLayout: {
			allowSwitching: false,
			allowInheriting: false,
			default: {
				type: 'flex',
			},
		},
	},
	save() {
		return (
			<div { ...useBlockProps.save() }>
				<InnerBlocks.Content />
			</div>
		);
	},
};

const deprecated: BlockDeprecation< QueryPaginationAttributes >[] = [ v1 ];

export default deprecated;
