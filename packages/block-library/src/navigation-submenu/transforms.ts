import { createBlock } from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import type { NavigationSubmenuAttributes } from './types';

const transforms = {
	to: [
		{
			type: 'block',
			blocks: [ 'core/navigation-link' ],
			isMatch: (
				_attributes: NavigationSubmenuAttributes,
				block: Block
			) => block?.innerBlocks?.length === 0,
			transform: ( attributes: NavigationSubmenuAttributes ) =>
				createBlock( 'core/navigation-link', attributes ),
		},
		{
			type: 'block',
			blocks: [ 'core/spacer' ],
			isMatch: (
				_attributes: NavigationSubmenuAttributes,
				block: Block
			) => block?.innerBlocks?.length === 0,
			transform: () => {
				return createBlock( 'core/spacer' );
			},
		},
		{
			type: 'block',
			blocks: [ 'core/site-logo' ],
			isMatch: (
				_attributes: NavigationSubmenuAttributes,
				block: Block
			) => block?.innerBlocks?.length === 0,
			transform: () => {
				return createBlock( 'core/site-logo' );
			},
		},
		{
			type: 'block',
			blocks: [ 'core/home-link' ],
			isMatch: (
				_attributes: NavigationSubmenuAttributes,
				block: Block
			) => block?.innerBlocks?.length === 0,
			transform: () => {
				return createBlock( 'core/home-link' );
			},
		},
		{
			type: 'block',
			blocks: [ 'core/social-links' ],
			isMatch: (
				_attributes: NavigationSubmenuAttributes,
				block: Block
			) => block?.innerBlocks?.length === 0,
			transform: () => {
				return createBlock( 'core/social-links' );
			},
		},
		{
			type: 'block',
			blocks: [ 'core/search' ],
			isMatch: (
				_attributes: NavigationSubmenuAttributes,
				block: Block
			) => block?.innerBlocks?.length === 0,
			transform: () => {
				return createBlock( 'core/search' );
			},
		},
	],
};

export default transforms as unknown as BlockConfiguration< NavigationSubmenuAttributes >[ 'transforms' ];
