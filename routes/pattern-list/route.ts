import { resolveSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';

/**
 * Route configuration for pattern list.
 */
export const route = {
	title: () => __( 'Patterns' ),
	loader: async () => {
		// Preload the view configuration the stage resolves its view from.
		await resolveSelect( coreStore ).getViewConfig(
			'postType',
			'wp_block'
		);
	},
};
