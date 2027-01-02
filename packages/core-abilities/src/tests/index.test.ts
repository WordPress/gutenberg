import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeAbility } from '@wordpress/abilities';
import apiFetch from '@wordpress/api-fetch';

vi.mock( import( '@wordpress/api-fetch' ), () => ( {
	default: vi.fn() as unknown as typeof apiFetch,
} ) );

const mockedApiFetch = vi.mocked( apiFetch );

const CATEGORY = {
	slug: 'test',
	label: 'Test',
	description: 'Test abilities.',
};

const ABILITIES = [
	[ 'test/read', { readonly: true, destructive: false, idempotent: true } ],
	[ 'test/create', { destructive: false, idempotent: false } ],
	[ 'test/destroy-once', { destructive: true, idempotent: false } ],
	[ 'test/update', { destructive: true, idempotent: true } ],
].map( ( [ name, annotations ] ) => ( {
	name,
	label: name,
	description: 'Test ability.',
	category: 'test',
	meta: { annotations },
} ) );

const INVALID_METHOD_ERROR = {
	code: 'rest_ability_invalid_method',
	message:
		'Abilities that perform destructive actions require DELETE method.',
	data: { status: 405 },
};

const INPUT = { id: 5, title: null };

const getRunPath = ( name: string ) =>
	`/wp-abilities/v1/abilities/${ name }/run`;

describe( 'core-abilities', () => {
	beforeAll( async () => {
		mockedApiFetch.mockImplementation( async ( { path } ) =>
			path?.startsWith( '/wp-abilities/v1/categories' )
				? [ CATEGORY ]
				: ABILITIES
		);
		// Importing the package fetches and registers the abilities.
		const { ready } = await import( '../index' );
		await ready;
	} );

	beforeEach( () => {
		mockedApiFetch.mockReset();
		mockedApiFetch.mockResolvedValue( 'result' );
	} );

	it( 'runs read-only abilities with GET and the input in the query string', async () => {
		await expect( executeAbility( 'test/read', { id: 5 } ) ).resolves.toBe(
			'result'
		);

		expect( mockedApiFetch.mock.calls ).toEqual( [
			[
				{
					path: `${ getRunPath( 'test/read' ) }?input%5Bid%5D=5`,
					method: 'GET',
				},
			],
		] );
	} );

	it.each( [ 'test/create', 'test/destroy-once' ] )(
		'runs %s with POST and the input in the body',
		async ( name ) => {
			await executeAbility( name, INPUT );

			expect( mockedApiFetch.mock.calls ).toEqual( [
				[
					{
						path: getRunPath( name ),
						method: 'POST',
						data: { input: INPUT },
					},
				],
			] );
		}
	);

	it( 'runs destructive and idempotent abilities with PUT and the input in the body', async () => {
		await expect( executeAbility( 'test/update', INPUT ) ).resolves.toBe(
			'result'
		);

		expect( mockedApiFetch.mock.calls ).toEqual( [
			[
				{
					path: getRunPath( 'test/update' ),
					method: 'PUT',
					data: { input: INPUT },
				},
			],
		] );
	} );

	it( 'omits the input when there is none', async () => {
		await executeAbility( 'test/update' );

		expect( mockedApiFetch.mock.calls ).toEqual( [
			[ { path: getRunPath( 'test/update' ), method: 'PUT' } ],
		] );
	} );

	it( 'falls back to DELETE when the server does not accept PUT', async () => {
		mockedApiFetch.mockRejectedValueOnce( INVALID_METHOD_ERROR );

		await expect(
			executeAbility( 'test/update', { id: 5 } )
		).resolves.toBe( 'result' );

		expect( mockedApiFetch.mock.calls ).toEqual( [
			[
				{
					path: getRunPath( 'test/update' ),
					method: 'PUT',
					data: { input: { id: 5 } },
				},
			],
			[
				{
					path: `${ getRunPath( 'test/update' ) }?input%5Bid%5D=5`,
					method: 'DELETE',
				},
			],
		] );
	} );

	it( 'does not retry when PUT fails for another reason', async () => {
		const error = {
			code: 'rest_ability_cannot_execute',
			message: 'Sorry, you are not allowed to execute this ability.',
			data: { status: 403 },
		};
		mockedApiFetch.mockRejectedValueOnce( error );

		await expect( executeAbility( 'test/update', INPUT ) ).rejects.toBe(
			error
		);

		expect( mockedApiFetch ).toHaveBeenCalledTimes( 1 );
		expect( console ).toHaveErrored();
	} );
} );
