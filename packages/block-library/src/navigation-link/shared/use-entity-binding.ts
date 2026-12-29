import { useCallback } from '@wordpress/element';
import {
	useBlockBindingsUtils,
	useBlockEditingMode,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type {
	NavigationLinkAttributes,
	NavigationLinkEntityRecord,
	UseEntityBindingOptions,
} from '../types';

/**
 * Builds entity binding configuration for navigation link URLs.
 * This function generates the structure used to bind navigation link URLs to their entity sources.
 *
 * Using a function instead of a constant allows for future enhancements where the binding
 * might need dynamic data (e.g., entity ID, context-specific arguments).
 *
 * @param  kind - The kind of entity. Only 'post-type' and 'taxonomy' are supported.
 * @return        Entity binding configuration object
 * @throws {Error} If kind is not 'post-type' or 'taxonomy'
 */
export function buildNavigationLinkEntityBinding( kind?: string ) {
	// Validate kind parameter exists.
	if ( kind === undefined ) {
		throw new Error(
			'buildNavigationLinkEntityBinding requires a kind parameter. ' +
				'Only "post-type" and "taxonomy" are supported.'
		);
	}

	// Validate kind parameter value.
	if ( kind !== 'post-type' && kind !== 'taxonomy' ) {
		throw new Error(
			`Invalid kind "${ kind }" provided to buildNavigationLinkEntityBinding. ` +
				`Only 'post-type' and 'taxonomy' are supported.`
		);
	}

	const source = kind === 'taxonomy' ? 'core/term-data' : 'core/post-data';

	return {
		url: {
			source,
			args: {
				field: 'link',
			},
		},
	};
}

/**
 * Returns the core-data entity kind and name for a navigation link.
 *
 * Shared by the hooks that fetch a link's entity record, so they all use the
 * same selector arguments and core-data only requests the record once.
 *
 * @param kind - The kind of link ('post-type' or 'taxonomy').
 * @param type - The post type or taxonomy of the link.
 * @return     The `[ kind, name ]` pair for `getEntityRecord`.
 */
export function getNavigationLinkEntity(
	kind?: string,
	type?: string
): [ string, string ] {
	if ( kind === 'taxonomy' ) {
		// Convert 'tag' back to 'post_tag' for the API call
		// (it was converted from 'post_tag' to 'tag' for storage in updateAttributes).
		return [ 'taxonomy', type === 'tag' ? 'post_tag' : type! ];
	}
	return [ 'postType', type! ];
}

/**
 * Shared hook for entity binding functionality in Navigation blocks.
 *
 * This hook provides common entity binding logic that can be used by both
 * Navigation Link and Navigation Submenu blocks to maintain feature parity.
 *
 * @param props            - Hook parameters
 * @param props.clientId   - Block client ID
 * @param props.attributes - Block attributes
 * @return Hook return value
 */
export function useEntityBinding( {
	clientId,
	attributes,
}: UseEntityBindingOptions ) {
	const { updateBlockBindings } = useBlockBindingsUtils( clientId );
	const { metadata, id, kind, type } = attributes;
	const blockEditingMode = useBlockEditingMode();

	const hasUrlBinding = !! metadata?.bindings?.url && !! id;
	const expectedSource =
		kind === 'post-type' ? 'core/post-data' : 'core/term-data';
	const hasCorrectBinding =
		hasUrlBinding && metadata?.bindings?.url?.source === expectedSource;

	// Check if the bound entity is available (not deleted) and return the entity record.
	const { isBoundEntityAvailable, entityRecord, isFrontPage } = useSelect(
		( select ) => {
			// First check: metadata/binding must exist
			if ( ! hasCorrectBinding || ! id ) {
				return { isBoundEntityAvailable: false, entityRecord: null };
			}

			const isPostType = kind === 'post-type';
			const isTaxonomy = kind === 'taxonomy';

			// Only check entity availability for post types and taxonomies.
			if ( ! isPostType && ! isTaxonomy ) {
				return { isBoundEntityAvailable: false, entityRecord: null };
			}

			// Skip check in disabled contexts to avoid unnecessary requests.
			if ( blockEditingMode === 'disabled' ) {
				return { isBoundEntityAvailable: true, entityRecord: null };
			}

			// Second check: entity must exist
			const { getEntityRecord, hasFinishedResolution } =
				select( coreStore );

			const [ entityType, typeForAPI ] = getNavigationLinkEntity(
				kind,
				type
			);
			const record = getEntityRecord( entityType, typeForAPI, id ) as
				NavigationLinkEntityRecord | undefined;
			const hasResolved = hasFinishedResolution( 'getEntityRecord', [
				entityType,
				typeForAPI,
				id,
			] );

			// If resolution has finished and entityRecord is undefined, the entity was deleted.
			// Return true if entity exists, false if deleted.
			const isAvailable = hasResolved ? record !== undefined : true;

			// A bound page is the homepage only when it is the static front
			// page. Its URL can't tell: a draft's plain permalink, such as
			// `/?page_id=123`, has the same path as the site root.
			const site = getEntityRecord( 'root', '__unstableBase' ) as
				{ show_on_front?: string; page_on_front?: number } | undefined;

			return {
				isBoundEntityAvailable: isAvailable,
				entityRecord: record || null,
				isFrontPage: record
					? isPostType &&
						type === 'page' &&
						site?.show_on_front === 'page' &&
						Number( record.id ) === site.page_on_front
					: undefined,
			};
		},
		[ kind, type, id, hasCorrectBinding, blockEditingMode ]
	);

	const clearBinding = useCallback( () => {
		if ( hasUrlBinding ) {
			updateBlockBindings( { url: undefined } );
		}
	}, [ updateBlockBindings, hasUrlBinding ] );

	const createBinding = useCallback(
		( updatedAttributes?: Partial< NavigationLinkAttributes > ) => {
			// Use updated attributes if provided, otherwise fall back to closure attributes.
			// updatedAttributes needed to access the most up-to-date data when called synchronously.
			const kindToUse = updatedAttributes?.kind ?? kind;

			// Avoid creating binding if no kind is provided.
			if ( ! kindToUse ) {
				return;
			}

			try {
				const binding = buildNavigationLinkEntityBinding( kindToUse );
				updateBlockBindings( binding );
			} catch ( error ) {
				// eslint-disable-next-line no-console
				console.warn(
					'Failed to create entity binding:',
					( error as Error ).message
				);
				// Don't create binding if validation fails.
			}
		},
		[ updateBlockBindings, kind ]
	);

	return {
		hasUrlBinding: hasCorrectBinding,
		isBoundEntityAvailable,
		entityRecord,
		isEntityHomepage: isFrontPage,
		clearBinding,
		createBinding,
	};
}
