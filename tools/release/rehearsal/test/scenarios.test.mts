import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../lib/scenarios.mts';

const scenario = ( name ) => SCENARIOS.find( ( item ) => item.name === name );

describe( 'already-tagged-head', () => {
	const selected = scenario( 'already-tagged-head' );
	const commit = 'a'.repeat( 40 );
	const before = new Map( [
		[ 'refs/heads/wp/latest', { commit } ],
		[ 'refs/tags/@wordpress/escape-html@1.0.0', { commit } ],
	] );
	const result = {
		before,
		uploads: [],
		refChanges: {
			created: [],
			updated: [],
			deleted: [],
			createdTagCount: 0,
		},
		leftoverPreparedRefs: [],
		steps: [ { pushes: [] } ],
	};
	const passes = ( state ) =>
		selected.checks( state ).every( ( check ) => check.pass );

	it( 'requires a successful release with no writes from a tagged head', () => {
		expect( selected.steps[ 0 ].expect ).toBe( 'success' );
		expect( passes( result ) ).toBe( true );
		expect( passes( { ...result, before: new Map() } ) ).toBe( false );
	} );

	it( 'rejects transient prepared refs, leftover refs, final ref changes and uploads', () => {
		expect(
			passes( {
				...result,
				steps: [
					{
						pushes: [
							{
								ref: 'refs/npm-release/wp-latest/commit',
								op: 'create',
							},
							{
								ref: 'refs/npm-release/wp-latest/commit',
								op: 'delete',
							},
						],
					},
				],
			} )
		).toBe( false );
		expect(
			passes( {
				...result,
				leftoverPreparedRefs: [ 'refs/npm-release/wp-latest/commit' ],
			} )
		).toBe( false );
		expect(
			passes( {
				...result,
				refChanges: { ...result.refChanges, createdTagCount: 1 },
			} )
		).toBe( false );
		expect(
			passes( {
				...result,
				uploads: [ { name: '@wordpress/escape-html' } ],
			} )
		).toBe( false );
	} );
} );

describe( 'no-reachable-tag', () => {
	const selected = scenario( 'no-reachable-tag' );
	const names = [ '@wordpress/escape-html', '@wordpress/i18n' ];
	const uploads = names.map( ( name ) => ( { name } ) );
	const passes = async ( eligible, actual ) =>
		(
			await selected.checks( {
				uploads: actual,
				readPublicPackageNames: async () => eligible,
			} )
		).every( ( check ) => check.pass );

	it( 'requires success and an upload for each eligible package', async () => {
		expect( selected.steps[ 0 ].expect ).toBe( 'success' );
		expect( await passes( names, uploads ) ).toBe( true );
		expect( await passes( names, uploads.slice( 0, 1 ) ) ).toBe( false );
		expect( await passes( names, [ uploads[ 0 ], uploads[ 0 ] ] ) ).toBe(
			false
		);
		expect( await passes( names, [] ) ).toBe( false );
		expect( await passes( [], [] ) ).toBe( false );
	} );
} );

it( 'requires the development resume to finish the first run’s prepared release', () => {
	const selected = scenario( 'development-partial-publish-resume' );
	const first = {
		uploads: Array.from( { length: 10 }, ( _, index ) => ( {
			name: `@wordpress/package-${ index }`,
			version: '1.0.0',
		} ) ),
		pushes: [
			{
				ref: 'refs/npm-release/wp-next/commit',
				op: 'create',
				new: 'a'.repeat( 40 ),
			},
		],
	};
	const resumed = {
		uploads: [ { name: '@wordpress/other', version: '1.0.0' } ],
		pushes: [],
	};
	const passes = ( steps, preparedCommits ) =>
		selected
			.checks( { steps, preparedCommits } )
			.every( ( check ) => check.pass );
	const prepared = [ first.pushes[ 0 ].new ];
	expect( selected.release.args ).toEqual( [ 'npm-next' ] );
	expect( passes( [ first, resumed ], prepared ) ).toBe( true );
	expect( passes( [ first, { ...resumed, uploads: [] } ], prepared ) ).toBe(
		false
	);
	expect(
		passes(
			[ first, { ...resumed, uploads: [ first.uploads[ 0 ] ] } ],
			prepared
		)
	).toBe( false );
	expect( passes( [ first, resumed ], [ 'b'.repeat( 40 ) ] ) ).toBe( false );
} );
