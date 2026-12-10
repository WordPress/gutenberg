import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiFetch from '@wordpress/api-fetch';
import wpTemplate from '../wp_template';
import type { TemplateWithStatus } from '../wp_template/set-templates-active';

vi.mock( import( '@wordpress/api-fetch' ), () => ( {
	default: vi.fn() as any,
} ) );

const template = (
	overrides: Partial< TemplateWithStatus > = {}
): TemplateWithStatus => ( {
	id: 'theme//front-page',
	type: 'wp_template',
	slug: 'front-page',
	title: 'Front Page',
	content: '',
	is_custom: false,
	source: 'theme',
	origin: 'theme',
	has_theme_file: true,
	author_text: 'Theme',
	is_active: true,
	...overrides,
} );

function createRegistry( inactiveTemplates: string[] = [] ) {
	vi.mocked( apiFetch ).mockResolvedValue( {
		inactive_templates: inactiveTemplates,
	} );
	const saveEntityRecord = vi.fn().mockResolvedValue( {} );
	const invalidateResolution = vi.fn();
	const invalidateResolutionForStoreSelector = vi.fn();
	const createSuccessNotice = vi.fn();
	const createErrorNotice = vi.fn();
	const cachedEntityRecords = new Map< unknown[], unknown >( [
		[ [ 'postType', 'wp_template', { per_page: -1 } ], true ],
		[ [ 'postType', 'page', { per_page: -1 } ], true ],
	] );
	const registry = {
		select: () => ( {
			getCachedResolvers: () => ( {
				getEntityRecords: cachedEntityRecords,
			} ),
		} ),
		dispatch: () => ( {
			saveEntityRecord,
			invalidateResolution,
			invalidateResolutionForStoreSelector,
			createSuccessNotice,
			createErrorNotice,
		} ),
	};
	return {
		registry,
		saveEntityRecord,
		invalidateResolution,
		invalidateResolutionForStoreSelector,
		createSuccessNotice,
		createErrorNotice,
	};
}

describe( 'wp_template', () => {
	beforeEach( () => {
		vi.mocked( apiFetch ).mockReset();
	} );

	it( 'maps the id of each template action to its JavaScript parts', () => {
		expect( Object.keys( wpTemplate ) ).toEqual( [
			'deactivate-template',
			'activate-template',
		] );
		for ( const parts of Object.values( wpTemplate ) ) {
			// The data of the action, such as its id and label, is
			// registered on the server.
			expect( parts ).not.toHaveProperty( 'id' );
			expect( 'callback' in parts ).toBe( true );
		}
	} );

	it( 'offers to deactivate the active templates but index', () => {
		const { isEligible } = wpTemplate[ 'deactivate-template' ];
		expect( isEligible?.( template() ) ).toBe( true );
		expect( isEligible?.( template( { is_active: false } ) ) ).toBe(
			false
		);
		expect( isEligible?.( template( { slug: 'index' } ) ) ).toBe( false );
		// Without the field, the server does not support deactivating.
		expect( isEligible?.( template( { is_active: undefined } ) ) ).toBe(
			false
		);
	} );

	it( 'offers to activate the inactive templates only', () => {
		const { isEligible } = wpTemplate[ 'activate-template' ];
		expect( isEligible?.( template( { is_active: false } ) ) ).toBe( true );
		expect( isEligible?.( template() ) ).toBe( false );
	} );

	it( 'adds the slugs of the deactivated templates to the setting', async () => {
		const {
			registry,
			saveEntityRecord,
			invalidateResolution,
			invalidateResolutionForStoreSelector,
		} = createRegistry( [ 'home' ] );
		const onActionPerformed = vi.fn();
		const items = [ template() ];

		await ( wpTemplate[ 'deactivate-template' ] as any ).callback( items, {
			registry,
			onActionPerformed,
		} );

		// The list is read from the server, not from the store.
		expect( apiFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/settings?_fields=inactive_templates',
		} );
		expect( saveEntityRecord ).toHaveBeenCalledWith(
			'root',
			'site',
			{ inactive_templates: [ 'home', 'front-page' ] },
			{ throwOnError: true }
		);
		// Only the template queries are requested again.
		expect( invalidateResolution ).toHaveBeenCalledTimes( 1 );
		expect( invalidateResolution ).toHaveBeenCalledWith(
			'getEntityRecords',
			[ 'postType', 'wp_template', { per_page: -1 } ]
		);
		// The template rendering a post or the homepage may have changed.
		expect( invalidateResolutionForStoreSelector ).toHaveBeenCalledWith(
			'getDefaultTemplateId'
		);
		expect( onActionPerformed ).toHaveBeenCalledWith( items );
	} );

	it( 'removes the slugs of the activated templates from the setting', async () => {
		const { registry, saveEntityRecord } = createRegistry( [
			'home',
			'front-page',
		] );

		await ( wpTemplate[ 'activate-template' ] as any ).callback(
			[ template( { is_active: false } ) ],
			{ registry }
		);

		expect( saveEntityRecord ).toHaveBeenCalledWith(
			'root',
			'site',
			{ inactive_templates: [ 'home' ] },
			{ throwOnError: true }
		);
	} );

	it( 'shows the error of a failed save', async () => {
		const { registry, saveEntityRecord, createErrorNotice } =
			createRegistry();
		saveEntityRecord.mockRejectedValue( {
			code: 'rest_forbidden',
			message: 'Sorry, you are not allowed to do that.',
		} );
		const onActionPerformed = vi.fn();

		await ( wpTemplate[ 'deactivate-template' ] as any ).callback(
			[ template() ],
			{ registry, onActionPerformed }
		);

		expect( createErrorNotice ).toHaveBeenCalledWith(
			'Sorry, you are not allowed to do that.',
			{ type: 'snackbar' }
		);
		expect( onActionPerformed ).not.toHaveBeenCalled();
	} );
} );
