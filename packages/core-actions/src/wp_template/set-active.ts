import apiFetch from '@wordpress/api-fetch';
import { store as coreStore } from '@wordpress/core-data';
import type { DataRegistry } from '@wordpress/data';
import { __, _n, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import type { Template } from '../shared/types';

export type TemplateWithStatus = Template & {
	slug?: string;
	is_active?: boolean;
};

/**
 * Whether a template can change status: any template but `index`, while the
 * server adds the `is_active` field.
 *
 * @param item The template.
 */
export function canChangeStatus( item: TemplateWithStatus ) {
	return (
		typeof item.is_active === 'boolean' &&
		!! item.slug &&
		item.slug !== 'index'
	);
}

/**
 * Activates or deactivates templates, shows a notice, and requests the
 * templates and the template lookups again.
 *
 * @param registry          The data registry.
 * @param templates         The templates.
 * @param active            Whether to activate the templates.
 * @param onActionPerformed Called with the templates once they are saved.
 */
export async function setActive(
	registry: DataRegistry,
	templates: TemplateWithStatus[],
	active: boolean,
	onActionPerformed?: ( items: TemplateWithStatus[] ) => void
) {
	const { createSuccessNotice, createErrorNotice } =
		registry.dispatch( noticesStore );
	try {
		await apiFetch( {
			path: '/wp/v2/inactive-templates',
			method: 'POST',
			data: {
				slugs: templates.map( ( template ) => template.slug ),
				active,
			},
		} );
	} catch ( error ) {
		const message = ( error as { message?: unknown } )?.message;
		createErrorNotice(
			typeof message === 'string' && message
				? message
				: __( 'An error occurred while changing the template status.' ),
			{ type: 'snackbar' }
		);
		return;
	}

	const count = templates.length;
	createSuccessNotice(
		active
			? sprintf(
					// translators: %d: The number of templates.
					_n(
						'%d template activated.',
						'%d templates activated.',
						count
					),
					count
				)
			: sprintf(
					// translators: %d: The number of templates.
					_n(
						'%d template deactivated.',
						'%d templates deactivated.',
						count
					),
					count
				),
		{ type: 'snackbar' }
	);

	// Templates carry their status, so the cached template queries are
	// requested again. So are the template lookups, since the template
	// rendering a post or the homepage may have changed: they are resolved
	// again right away, because memoized selectors such as `getHomePage()`
	// only ask for them again once their value changes.
	const { invalidateResolution } = registry.dispatch( coreStore );
	const resolvers = registry
		.select( coreStore )
		.getCachedResolvers() as Record<
		string,
		Map< unknown[], unknown > | undefined
	>;
	for ( const selector of [
		'getEntityRecords',
		'getEntityRecord',
	] as const ) {
		resolvers[ selector ]?.forEach( ( _value, args ) => {
			if ( args[ 0 ] === 'postType' && args[ 1 ] === 'wp_template' ) {
				invalidateResolution( selector, args );
			}
		} );
	}
	resolvers.getDefaultTemplateId?.forEach( ( _value, args ) => {
		invalidateResolution( 'getDefaultTemplateId', args );
		registry
			.resolveSelect( coreStore )
			.getDefaultTemplateId( args[ 0 ] as { slug: string } )
			// The lookup is requested again the next time it is needed.
			.catch( () => {} );
	} );
	onActionPerformed?.( templates );
}
