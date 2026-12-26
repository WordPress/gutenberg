import { registerAbility, registerAbilityCategory } from '@wordpress/abilities';
import type {
	Ability,
	AbilityCategory,
	AbilityInput,
	AbilityOutput,
} from '@wordpress/abilities';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

/**
 * API endpoint constants.
 */
const API_BASE = '/wp-abilities/v1';
const ABILITIES_ENDPOINT = `${ API_BASE }/abilities`;
const CATEGORIES_ENDPOINT = `${ API_BASE }/categories`;

/**
 * Runs an ability through the REST API with the given HTTP method.
 *
 * @param name   The ability name.
 * @param method The HTTP method.
 * @param input  The ability input.
 * @return The ability output.
 */
function runAbility(
	name: string,
	method: 'GET' | 'POST' | 'PUT' | 'DELETE',
	input: AbilityInput
): Promise< AbilityOutput > {
	const path = `${ ABILITIES_ENDPOINT }/${ name }/run`;

	if ( input === null || input === undefined ) {
		return apiFetch< AbilityOutput >( { path, method } );
	}

	// GET and DELETE send the input as query parameters, POST and PUT in the body.
	if ( method === 'GET' || method === 'DELETE' ) {
		return apiFetch< AbilityOutput >( {
			path: addQueryArgs( path, { input } ),
			method,
		} );
	}

	return apiFetch< AbilityOutput >( { path, method, data: { input } } );
}

/**
 * Creates a serverCallback function for a WordPress REST API ability.
 *
 * Input and output validation happens on the server side for these abilities.
 *
 * @param ability The ability to create a callback for.
 * @return The serverCallback function.
 */
function createServerCallback(
	ability: Ability
): ( input: AbilityInput ) => Promise< AbilityOutput > {
	return async ( input: AbilityInput ) => {
		// Determine HTTP method based on ability annotations.
		const { readonly, destructive, idempotent } =
			ability.meta?.annotations ?? {};

		if ( readonly ) {
			return runAbility( ability.name, 'GET', input );
		}

		if ( ! destructive || ! idempotent ) {
			return runAbility( ability.name, 'POST', input );
		}

		try {
			return await runAbility( ability.name, 'PUT', input );
		} catch ( error ) {
			// WordPress versions before 7.3 accept only DELETE for these abilities.
			// They check the method before they run the ability, so it runs only once.
			if (
				( error as { code?: string } | undefined )?.code !==
				'rest_ability_invalid_method'
			) {
				throw error;
			}
			return runAbility( ability.name, 'DELETE', input );
		}
	};
}

/**
 * Fetches and registers all ability categories from WordPress.
 */
async function initializeCategories(): Promise< void > {
	try {
		const categories = await apiFetch< AbilityCategory[] >( {
			path: addQueryArgs( CATEGORIES_ENDPOINT, {
				per_page: -1,
				context: 'edit',
			} ),
		} );

		if ( categories && Array.isArray( categories ) ) {
			for ( const category of categories ) {
				registerAbilityCategory( category.slug, {
					label: category.label,
					description: category.description,
					meta: {
						annotations: { serverRegistered: true },
					},
				} );
			}
		}
	} catch ( error ) {
		// eslint-disable-next-line no-console
		console.error( 'Failed to fetch ability categories:', error );
	}
}

/**
 * Fetches and registers all abilities from WordPress.
 */
async function initializeAbilities(): Promise< void > {
	try {
		const abilities = await apiFetch< Ability[] >( {
			path: addQueryArgs( ABILITIES_ENDPOINT, {
				per_page: -1,
				context: 'edit',
			} ),
		} );

		if ( abilities && Array.isArray( abilities ) ) {
			for ( const ability of abilities ) {
				// Register the ability with a callback
				// The abilities package filters annotations to allowed keys
				registerAbility( {
					...ability,
					callback: createServerCallback( ability ),
					meta: {
						annotations: {
							...ability.meta?.annotations,
							serverRegistered: true,
						},
					},
				} );
			}
		}
	} catch ( error ) {
		// eslint-disable-next-line no-console
		console.error( 'Failed to fetch abilities:', error );
	}
}

/**
 * Initialize WordPress abilities integration.
 */
async function initialize(): Promise< void > {
	// Fetch and register categories, then abilities
	await initializeCategories();
	await initializeAbilities();
}

// Auto-initialize on import.
export const ready: Promise< void > = initialize();
