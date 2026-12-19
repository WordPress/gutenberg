import { describe, expect, it } from 'vitest';
import { findHardcodedColors } from '../colors.ts';
import {
	NONE,
	QUESTION_ID,
	buildRequest,
	readTokensGuide,
} from '../question.ts';

describe( 'buildRequest', () => {
	it( 'asks which token of the property fits, with each description and a none option', () => {
		const [ { context } ] = findHardcodedColors(
			'a:hover { background: #f0f0f0; }',
			'style.scss'
		);
		const request = buildRequest( context!, 'guide', 'jev' );
		const { type, criteria } = request.questions[ QUESTION_ID ];

		expect( request.model ).toBe( 'jev' );
		expect( request.state ).toBe( context );
		expect( type ).toBe( 'choice' );
		expect( Object.keys( criteria ) ).toContain(
			'--wpds-color-background-interactive-neutral-weak-active'
		);
		expect(
			Object.keys( criteria ).filter(
				( option ) =>
					option !== NONE &&
					! option.startsWith( '--wpds-color-background-' )
			)
		).toEqual( [] );
		expect( Object.values( criteria ).every( Boolean ) ).toBe( true );
		expect( criteria[ NONE ] ).toMatch( /^No token fits/ );
	} );
} );

describe( 'readTokensGuide', () => {
	it( 'reads the guidance of tokens.md without the generated token tables', () => {
		const guide = readTokensGuide();

		expect( guide.startsWith( '## How to pick a token' ) ).toBe( true );
		expect( guide ).not.toContain( '## Semantic tokens' );
	} );
} );
