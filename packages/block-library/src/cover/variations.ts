import { __ } from '@wordpress/i18n';
import { cover } from '@wordpress/icons';
import type { BlockVariation } from '@wordpress/blocks';

const variations: BlockVariation[] = [
	{
		name: 'cover',
		title: __( 'Cover' ),
		description: __( 'Add an image or video with a text overlay.' ),
		attributes: { layout: { type: 'constrained' } },
		isDefault: true,
		icon: cover,
	},
];

export default variations;
