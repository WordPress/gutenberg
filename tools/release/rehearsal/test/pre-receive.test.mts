import { describe, expect, it } from 'vitest';
import { classify, findRejectingRule } from '../lib/pre-receive.mts';

const ZERO = '0'.repeat( 40 );
const A = 'a'.repeat( 40 );
const B = 'b'.repeat( 40 );

describe( 'pre-receive rules', () => {
	it( 'classifies ref updates', () => {
		expect( classify( ZERO, A ) ).toBe( 'create' );
		expect( classify( A, B ) ).toBe( 'update' );
		expect( classify( A, ZERO ) ).toBe( 'delete' );
	} );

	it( 'matches ref, operation and subject', () => {
		const rules = [
			{
				name: 'version commit',
				ref: '^refs/heads/wp/next$',
				op: 'update',
				subject: '^chore\\(release\\): publish',
			},
			{ name: 'prepared refs', ref: '^refs/npm-release/', op: 'delete' },
		];
		const subject = ( text ) => () => text;
		expect(
			findRejectingRule(
				rules,
				{ ref: 'refs/heads/wp/next', op: 'update' },
				subject( 'chore(release): publish' )
			)?.name
		).toBe( 'version commit' );
		expect(
			findRejectingRule(
				rules,
				{ ref: 'refs/heads/wp/next', op: 'update' },
				subject( 'Update changelog files' )
			)
		).toBe( null );
		expect(
			findRejectingRule(
				rules,
				{ ref: 'refs/npm-release/wp-next/commit', op: 'create' },
				subject( '' )
			)
		).toBe( null );
		expect(
			findRejectingRule(
				rules,
				{ ref: 'refs/npm-release/wp-next/commit', op: 'delete' },
				subject( '' )
			)?.name
		).toBe( 'prepared refs' );
	} );
} );
