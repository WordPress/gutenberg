import apiFetch from '@wordpress/api-fetch';
import { store as coreStore } from '@wordpress/core-data';
import type { DataRegistry } from '@wordpress/data';
import { __, _n, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { getItemTitle } from '../shared/utils';
import type { CoreDataError, Template } from '../shared/types';

/**
 * A template with the `is_active` REST field, which the server adds while
 * templates can be deactivated.
 */
export type TemplateWithStatus = Template & {
	slug?: string;
	is_active?: boolean;
};

/**
 * Whether a template can be deactivated or activated: any template but
 * `index`, which every template hierarchy ends with, while the server
 * supports deactivating templates, which it says with the `is_active` field.
 *
 * @param item The template.
 * @return Whether the template can change status.
 */
export function canChangeTemplateStatus( item: TemplateWithStatus ) {
	return (
		item.type === 'wp_template' &&
		typeof item.is_active === 'boolean' &&
		!! item.slug &&
		item.slug !== 'index'
	);
}

/**
 * Requests the templates again, so their `is_active` field follows the
 * setting. It goes through the cached template queries one by one, which
 * belong to the lists and editors showing templates, rather than through
 * every query of the store. The template lookups, which the editors use to
 * find the template rendering a post or the homepage, are all requested
 * again: any of them can resolve to another template now.
 *
 * @param registry The data registry.
 */
function invalidateTemplateResolutions( registry: DataRegistry ) {
	const resolvers = registry
		.select( coreStore )
		.getCachedResolvers() as Record<
		string,
		| {
				forEach: (
					callback: ( value: unknown, args: unknown[] ) => void
				) => void;
		  }
		| undefined
	>;
	const selectorNames = [ 'getEntityRecords', 'getEntityRecord' ] as const;
	for ( const selectorName of selectorNames ) {
		// These behave like a Map, with the selector's arguments as the key.
		resolvers[ selectorName ]?.forEach( ( _value, args ) => {
			if ( args[ 0 ] === 'postType' && args[ 1 ] === 'wp_template' ) {
				registry
					.dispatch( coreStore )
					.invalidateResolution( selectorName, args );
			}
		} );
	}
	registry
		.dispatch( coreStore )
		.invalidateResolutionForStoreSelector( 'getDefaultTemplateId' );
}

/**
 * Deactivates or activates templates: saves the `inactive_templates` site
 * setting with or without their slugs, shows a notice, and requests the
 * templates again.
 *
 * @param registry          The data registry.
 * @param templates         The templates.
 * @param isActive          Whether to activate the templates, or deactivate
 *                          them.
 * @param onActionPerformed Called with the templates once the setting is
 *                          saved.
 */
export async function setTemplatesActive(
	registry: DataRegistry,
	templates: TemplateWithStatus[],
	isActive: boolean,
	onActionPerformed?: ( items: TemplateWithStatus[] ) => void
) {
	const { createSuccessNotice, createErrorNotice } =
		registry.dispatch( noticesStore );
	const slugs = templates
		.filter( canChangeTemplateStatus )
		.map( ( template ) => template.slug as string );

	try {
		// The list is read from the server rather than from the store, right
		// before it is saved, so a change made meanwhile in another tab, or by
		// another user, is kept.
		const settings = await apiFetch< { inactive_templates?: unknown } >( {
			path: '/wp/v2/settings?_fields=inactive_templates',
		} );
		const current = Array.isArray( settings?.inactive_templates )
			? ( settings.inactive_templates as string[] )
			: [];
		const inactiveTemplates = isActive
			? current.filter( ( slug ) => ! slugs.includes( slug ) )
			: [ ...new Set( [ ...current, ...slugs ] ) ];

		// Without `throwOnError`, a failed save resolves with `undefined` and
		// the success notice would show.
		await registry
			.dispatch( coreStore )
			.saveEntityRecord(
				'root',
				'site',
				{ inactive_templates: inactiveTemplates },
				{ throwOnError: true }
			);
	} catch ( error ) {
		const typedError = error as CoreDataError;
		const fallback = isActive
			? __( 'An error occurred while activating the template.' )
			: __( 'An error occurred while deactivating the template.' );
		createErrorNotice(
			typedError?.message && typedError.code !== 'unknown_error'
				? typedError.message
				: fallback,
			{ type: 'snackbar' }
		);
		return;
	}

	let message;
	if ( templates.length === 1 ) {
		message = isActive
			? sprintf(
					// translators: %s: The title of the template.
					__( '"%s" activated.' ),
					getItemTitle( templates[ 0 ] )
				)
			: sprintf(
					// translators: %s: The title of the template.
					__( '"%s" deactivated.' ),
					getItemTitle( templates[ 0 ] )
				);
	} else {
		message = isActive
			? sprintf(
					// translators: %d: The number of templates.
					_n(
						'%d template activated.',
						'%d templates activated.',
						templates.length
					),
					templates.length
				)
			: sprintf(
					// translators: %d: The number of templates.
					_n(
						'%d template deactivated.',
						'%d templates deactivated.',
						templates.length
					),
					templates.length
				);
	}
	createSuccessNotice( message, {
		type: 'snackbar',
		id: 'template-status-action',
	} );

	invalidateTemplateResolutions( registry );
	onActionPerformed?.( templates );
}
