import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiFetch from '@wordpress/api-fetch';
import wpTemplate from '../wp_template';
import type { TemplateWithStatus } from '../wp_template';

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

function createRegistry() {
	const dispatch = {
		invalidateResolution: vi.fn(),
		createSuccessNotice: vi.fn(),
		createErrorNotice: vi.fn(),
	};
	const cachedEntityRecords = new Map< unknown[], unknown >( [
		[ [ 'postType', 'wp_template', { per_page: -1 } ], true ],
		[ [ 'postType', 'page', { per_page: -1 } ], true ],
	] );
	const lookup = { slug: 'front-page' };
	const getDefaultTemplateId = vi.fn().mockResolvedValue( '' );
	const registry = {
		dispatch: () => dispatch,
		select: () => ( {
			getCachedResolvers: () => ( {
				getEntityRecords: cachedEntityRecords,
				getDefaultTemplateId: new Map( [ [ [ lookup ], true ] ] ),
			} ),
		} ),
		resolveSelect: () => ( { getDefaultTemplateId } ),
	};
	return { registry, dispatch, getDefaultTemplateId, lookup };
}

describe( 'wp_template', () => {
	beforeEach( () => {
		vi.mocked( apiFetch ).mockReset();
	} );

	it( 'offers each action for the templates it applies to', () => {
		const deactivate = wpTemplate[ 'deactivate-template' ].isEligible!;
		const activate = wpTemplate[ 'activate-template' ].isEligible!;

		expect( deactivate( template() ) ).toBe( true );
		expect( activate( template() ) ).toBe( false );
		expect( activate( template( { is_active: false } ) ) ).toBe( true );
		// `index` is always active.
		expect( deactivate( template( { slug: 'index' } ) ) ).toBe( false );
		// Without the field, the server does not support deactivating.
		expect( deactivate( template( { is_active: undefined } ) ) ).toBe(
			false
		);
	} );

	it( 'saves the status and requests the templates again', async () => {
		vi.mocked( apiFetch ).mockResolvedValue( [ 'front-page' ] );
		const { registry, dispatch, getDefaultTemplateId, lookup } =
			createRegistry();
		const onActionPerformed = vi.fn();
		const items = [ template() ];

		await ( wpTemplate[ 'deactivate-template' ] as any ).callback( items, {
			registry,
			onActionPerformed,
		} );

		expect( apiFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/inactive-templates',
			method: 'POST',
			data: { slugs: [ 'front-page' ], active: false },
		} );
		// Only the template queries are requested again, and the lookups,
		// which are resolved again right away.
		expect( dispatch.invalidateResolution ).toHaveBeenCalledTimes( 2 );
		expect( dispatch.invalidateResolution ).toHaveBeenCalledWith(
			'getEntityRecords',
			[ 'postType', 'wp_template', { per_page: -1 } ]
		);
		expect( dispatch.invalidateResolution ).toHaveBeenCalledWith(
			'getDefaultTemplateId',
			[ lookup ]
		);
		expect( getDefaultTemplateId ).toHaveBeenCalledWith( lookup );
		expect( onActionPerformed ).toHaveBeenCalledWith( items );
	} );

	it( 'shows the error of a failed request', async () => {
		vi.mocked( apiFetch ).mockRejectedValue( {
			code: 'rest_forbidden',
			message: 'Sorry, you are not allowed to do that.',
		} );
		const { registry, dispatch } = createRegistry();
		const onActionPerformed = vi.fn();

		await ( wpTemplate[ 'activate-template' ] as any ).callback(
			[ template( { is_active: false } ) ],
			{ registry, onActionPerformed }
		);

		expect( dispatch.createErrorNotice ).toHaveBeenCalledWith(
			'Sorry, you are not allowed to do that.',
			{ type: 'snackbar' }
		);
		expect( onActionPerformed ).not.toHaveBeenCalled();
	} );
} );
