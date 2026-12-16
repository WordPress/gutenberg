import { __ } from '@wordpress/i18n';
import { customLink as linkIcon } from '@wordpress/icons';
import type { BlockVariation } from '@wordpress/blocks';
import type { NavigationLinkAttributes } from './types';

const variations: BlockVariation< NavigationLinkAttributes >[] = [
	{
		name: 'custom-link',
		title: __( 'Custom Link' ),
		description: __( 'Add a custom link to your navigation.' ),
		icon: linkIcon,
		attributes: {
			kind: 'custom',
		},
		isActive: ( blockAttributes ) => blockAttributes.kind === 'custom',
		isDefault: true,
		scope: [ 'inserter' ],
	},
];

export default variations;
