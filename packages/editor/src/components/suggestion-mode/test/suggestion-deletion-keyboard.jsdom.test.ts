import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { RichTextData } from '@wordpress/rich-text';
import {
	unregisterSuggestionFormats,
	registerSuggestionFormat,
} from '../../inline-suggestions';
import {
	collapsedDeleteDisposition,
	collapsedDeleteTarget,
	expandBufferedDeleteRun,
	isBufferedDeleteRepeat,
	isContiguousDeleteRun,
	isDeletionTargetUnchanged,
	isWithinOwnAddition,
	sliceValueToHTML,
} from '../suggestion-deletion-keyboard';

// The editor store pulls in `@wordpress/viewport`, which reads
// `window.matchMedia` while loading.
vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

describe( 'sliceValueToHTML', () => {
	beforeAll( () => {
		registerSuggestionFormat();
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
	} );

	it( 'serializes a plain slice', () => {
		expect( sliceValueToHTML( 'Hello world', 6, 11 ) ).toBe( 'world' );
	} );

	it( 'slices a parsed value by the offsets of its collapsed text', () => {
		const element = document.createElement( 'p' );
		element.innerHTML = 'Hello  world';
		expect(
			sliceValueToHTML( RichTextData.fromHTMLElement( element ), 6, 11 )
		).toBe( 'world' );
	} );

	it( 'keeps inline formatting inside the slice', () => {
		const value = RichTextData.fromHTMLString(
			'Hello <strong>bold</strong> world'
		);
		// "bold world" spans the formatted run and trailing text.
		expect( sliceValueToHTML( value, 6, 16 ) ).toBe(
			'<strong>bold</strong> world'
		);
	} );

	it( 'clips formatting that extends past the slice', () => {
		const value = RichTextData.fromHTMLString(
			'a <em>emphasized run</em> z'
		);
		// Slice covers only part of the <em> run: the emphasis survives on
		// the covered part.
		expect( sliceValueToHTML( value, 2, 7 ) ).toBe( '<em>empha</em>' );
	} );

	it( 'keeps link formatting and attributes', () => {
		const value = RichTextData.fromHTMLString(
			'go <a href="https://w.org">here</a> now'
		);
		expect( sliceValueToHTML( value, 3, 7 ) ).toBe(
			'<a href="https://w.org">here</a>'
		);
	} );

	it( 'unwraps suggestion markers inside the slice', () => {
		// The marker points at this post's note; a pasted copy would bind a
		// second run to the same suggestion.
		const value = RichTextData.fromHTMLString(
			`ab <mark class="wp-suggestion-add" data-suggestion-id="4" data-suggestion-type="add"><strong>cd</strong></mark> ef`
		);
		expect( sliceValueToHTML( value, 0, value.text.length ) ).toBe(
			'ab <strong>cd</strong> ef'
		);
	} );

	it( 'returns an empty string for non-string-like values', () => {
		expect( sliceValueToHTML( undefined, 0, 2 ) ).toBe( '' );
		expect( sliceValueToHTML( null, 0, 2 ) ).toBe( '' );
		expect( sliceValueToHTML( 42, 0, 2 ) ).toBe( '' );
	} );
} );

describe( 'isContiguousDeleteRun', () => {
	const run = {
		clientId: 'a',
		attributeKey: 'content',
		id: 7,
		start: 2,
		end: 3,
		caret: 2,
		dir: 'forward',
	};
	const at = ( overrides?: any ) => ( {
		clientId: 'a',
		attributeKey: 'content',
		isBackward: false,
		pos: 2,
		...overrides,
	} );

	it( 'continues a run whose caret has not moved', () => {
		expect( isContiguousDeleteRun( run, at() ) ).toBe( true );
	} );

	it( 'does not continue without a run', () => {
		expect( isContiguousDeleteRun( null, at() ) ).toBe( false );
	} );

	it( 'does not continue before the note id resolves', () => {
		expect( isContiguousDeleteRun( { ...run, id: null }, at() ) ).toBe(
			false
		);
	} );

	it( 'does not continue in the opposite direction', () => {
		expect( isContiguousDeleteRun( run, at( { isBackward: true } ) ) ).toBe(
			false
		);
	} );

	it( 'does not continue after the caret moves', () => {
		expect( isContiguousDeleteRun( run, at( { pos: 5 } ) ) ).toBe( false );
	} );

	it( 'does not continue in another block or attribute', () => {
		expect( isContiguousDeleteRun( run, at( { clientId: 'b' } ) ) ).toBe(
			false
		);
		expect(
			isContiguousDeleteRun( run, at( { attributeKey: 'citation' } ) )
		).toBe( false );
	} );
} );

describe( 'isBufferedDeleteRepeat', () => {
	const inFlight = {
		clientId: 'a',
		attributeKey: 'content',
		id: null,
		start: 4,
		end: 5,
		caret: 4,
		dir: 'backward',
		steps: 1,
	};
	const key = { clientId: 'a', attributeKey: 'content', isBackward: true };

	it( 'counts a repeat in the same field and direction', () => {
		expect( isBufferedDeleteRepeat( inFlight, key ) ).toBe( true );
	} );

	it( 'does not count a keystroke once the run has its id', () => {
		expect( isBufferedDeleteRepeat( { ...inFlight, id: 9 }, key ) ).toBe(
			false
		);
		expect( isBufferedDeleteRepeat( null, key ) ).toBe( false );
	} );

	it( 'does not count a delete in the opposite direction', () => {
		expect(
			isBufferedDeleteRepeat( inFlight, { ...key, isBackward: false } )
		).toBe( false );
	} );

	it( 'does not count a delete in another block or attribute', () => {
		expect(
			isBufferedDeleteRepeat( inFlight, { ...key, clientId: 'b' } )
		).toBe( false );
		expect(
			isBufferedDeleteRepeat( inFlight, {
				...key,
				attributeKey: 'citation',
			} )
		).toBe( false );
	} );

	it( 'does not count a delete after the caret moved within the field', () => {
		const anchored = { ...inFlight, anchorPos: 5 };
		expect( isBufferedDeleteRepeat( anchored, { ...key, pos: 5 } ) ).toBe(
			true
		);
		expect( isBufferedDeleteRepeat( anchored, { ...key, pos: 2 } ) ).toBe(
			false
		);
	} );
} );

describe( 'isDeletionTargetUnchanged', () => {
	it( 'accepts a value whose text still matches', () => {
		const value = RichTextData.fromHTMLString( 'Hello <em>world</em>' );
		expect( isDeletionTargetUnchanged( 'Hello world', value ) ).toBe(
			true
		);
		expect(
			isDeletionTargetUnchanged( 'Hello world', 'Hello world' )
		).toBe( true );
	} );

	it( 'rejects a value whose text moved under the resolved offsets', () => {
		expect(
			isDeletionTargetUnchanged(
				'Hello world',
				RichTextData.fromHTMLString( 'Hello big world' )
			)
		).toBe( false );
		expect( isDeletionTargetUnchanged( 'Hello world', undefined ) ).toBe(
			false
		);
	} );
} );

describe( 'collapsedDeleteTarget', () => {
	it( 'anchors a new run on the grapheme next to the caret', () => {
		expect( collapsedDeleteTarget( 'abcdef', 3, false ) ).toEqual( {
			start: 3,
			end: 4,
		} );
		expect( collapsedDeleteTarget( 'abcdef', 3, true ) ).toEqual( {
			start: 2,
			end: 3,
		} );
	} );

	it( 'grows a forward run from the run end, not the parked caret', () => {
		// The caret stays at 0 across the whole run, so reading the target
		// from `pos` would re-target "a" on every repeat.
		const run = { start: 0, end: 1, caret: 0 };
		expect( collapsedDeleteTarget( 'abcdef', 0, false, run ) ).toEqual( {
			start: 1,
			end: 2,
		} );
		run.end = 2;
		expect( collapsedDeleteTarget( 'abcdef', 0, false, run ) ).toEqual( {
			start: 2,
			end: 3,
		} );
	} );

	it( 'grows a backward run from the run start', () => {
		const run = { start: 4, end: 6, caret: 4 };
		expect( collapsedDeleteTarget( 'abcdef', 4, true, run ) ).toEqual( {
			start: 3,
			end: 4,
		} );
	} );

	it( 'returns null at the value edges', () => {
		expect( collapsedDeleteTarget( 'abcdef', 0, true ) ).toBeNull();
		expect( collapsedDeleteTarget( 'abcdef', 6, false ) ).toBeNull();
		// A forward run that has reached the end of the value.
		expect(
			collapsedDeleteTarget( 'abcdef', 0, false, {
				start: 0,
				end: 6,
				caret: 0,
			} )
		).toBeNull();
	} );

	it( 'steps over a whole emoji grapheme in both directions', () => {
		const text = 'a👨‍👩‍👧b';
		const family = text.slice( 1, text.length - 1 );
		const forward = collapsedDeleteTarget( text, 1, false )!;
		expect( text.slice( forward.start, forward.end ) ).toBe( family );
		// And when growing a run that has already marked the leading "a".
		const grown = collapsedDeleteTarget( text, 0, false, {
			start: 0,
			end: 1,
			caret: 0,
		} )!;
		expect( text.slice( grown.start, grown.end ) ).toBe( family );
	} );
} );

describe( 'collapsedDeleteDisposition', () => {
	const marker = [ { type: 'core/suggestion-del' } ];
	// "abcdef" whose leading "ab" already carries a marker.
	const marked = [
		marker,
		marker,
		undefined,
		undefined,
		undefined,
		undefined,
	];
	const unmarked = new Array( 6 ).fill( undefined );
	const forwardRun = ( end: number ) => ( {
		clientId: 'a',
		attributeKey: 'content',
		id: 7,
		start: 0,
		end,
		caret: 0,
		dir: 'forward',
	} );
	const decide = ( overrides?: any ) =>
		collapsedDeleteDisposition( {
			text: 'abcdef',
			formats: unmarked,
			pos: 3,
			isBackward: false,
			run: null,
			...overrides,
		} );

	it( 'marks a grapheme that carries no marker', () => {
		expect( decide() ).toBe( 'mark' );
		expect( decide( { isBackward: true } ) ).toBe( 'mark' );
	} );

	it( 'grows a run past its own marker rather than refusing it', () => {
		// The caret is parked inside the marker the run opened; the target
		// comes from the run's far edge, which is still free text.
		expect(
			decide( { formats: marked, pos: 0, run: forwardRun( 2 ) } )
		).toBe( 'mark' );
	} );

	it( 'refuses a keystroke aimed into an existing marker', () => {
		// No run in progress: an arrow key is all it takes to park the caret
		// inside a marker an earlier run left behind. Falling through would
		// have the browser remove text that is only proposed for removal.
		expect( decide( { formats: marked, pos: 1 } ) ).toBe( 'refuse' );
		expect( decide( { formats: marked, pos: 2, isBackward: true } ) ).toBe(
			'refuse'
		);
	} );

	it( 'marks a grapheme inside another author’s addition', () => {
		// A deletion nested in someone's addition is its own suggestion.
		const addition = [
			{
				type: 'core/suggestion-add',
				attributes: {
					'data-suggestion-id': '4',
					'data-author': '2',
				},
			},
		];
		const formats = [ addition, addition, addition, addition ];
		expect(
			decide( {
				text: 'abcd',
				formats,
				pos: 2,
				authorToken: '1',
			} )
		).toBe( 'mark' );
	} );

	it( 'marks a grapheme in another author’s deletion as a second deletion', () => {
		const deletion = [
			{
				type: 'core/suggestion-del',
				attributes: {
					'data-suggestion-id': '4',
					'data-author': '2',
				},
			},
		];
		expect(
			decide( {
				text: 'abcd',
				formats: [ deletion, deletion, deletion, deletion ],
				pos: 2,
				authorToken: '1',
			} )
		).toBe( 'mark' );
	} );

	it( 'refuses a forward run that has reached the end of the value', () => {
		expect(
			decide( {
				text: 'ab',
				formats: marked,
				pos: 0,
				run: forwardRun( 2 ),
			} )
		).toBe( 'refuse' );
	} );

	it( 'leaves a block edge with no run to the default path', () => {
		// Native block merges still have to happen.
		expect( decide( { pos: 6 } ) ).toBe( 'default' );
		expect( decide( { pos: 0, isBackward: true } ) ).toBe( 'default' );
	} );

	it( 'leaves a backward run at offset 0 to the default path', () => {
		// Backspace there merges with the previous block; it does not reach
		// into the marker.
		expect(
			decide( {
				formats: marked,
				pos: 0,
				isBackward: true,
				run: { ...forwardRun( 2 ), dir: 'backward' },
			} )
		).toBe( 'default' );
	} );
} );

describe( 'expandBufferedDeleteRun', () => {
	const marker = [
		{
			type: 'core/suggestion-del',
			attributes: { 'data-suggestion-id': '9' },
		},
	];

	it( 'grows one grapheme per buffered repeat', () => {
		expect(
			expandBufferedDeleteRun( {
				text: 'abcd',
				formats: new Array( 4 ).fill( undefined ),
				start: 3,
				end: 4,
				isBackward: true,
				repeats: 2,
			} )
		).toEqual( { start: 1, end: 4, blocked: false } );
	} );

	it( 'stops at a foreign suggestion instead of taking it over', () => {
		// `X` is another suggestion's addition right before `ab`. Three
		// Backspaces were buffered from the caret after `b`; the third
		// would have wrapped `X` in this deletion's marker.
		expect(
			expandBufferedDeleteRun( {
				text: 'Xab',
				formats: [ marker, undefined, undefined ],
				start: 2,
				end: 3,
				isBackward: true,
				repeats: 2,
			} )
		).toMatchObject( { start: 1, end: 3, blocked: true } );
	} );

	it( 'stops at a foreign suggestion going forward', () => {
		expect(
			expandBufferedDeleteRun( {
				text: 'abX',
				formats: [ undefined, undefined, marker ],
				start: 0,
				end: 1,
				isBackward: false,
				repeats: 3,
			} )
		).toMatchObject( { start: 0, end: 2, blocked: true } );
	} );

	it( 'grows into another author’s addition', () => {
		const addition = [
			{
				type: 'core/suggestion-add',
				attributes: {
					'data-suggestion-id': '4',
					'data-author': '2',
				},
			},
		];
		expect(
			expandBufferedDeleteRun( {
				text: 'Xab',
				formats: [ addition, undefined, undefined ],
				start: 2,
				end: 3,
				isBackward: true,
				repeats: 2,
				authorToken: '1',
			} )
		).toEqual( { start: 0, end: 3, blocked: false } );
	} );

	it( 'grows over another author’s deletion', () => {
		const deletion = [
			{
				type: 'core/suggestion-del',
				attributes: {
					'data-suggestion-id': '4',
					'data-author': '2',
				},
			},
		];
		expect(
			expandBufferedDeleteRun( {
				text: 'Xab',
				formats: [ deletion, undefined, undefined ],
				start: 2,
				end: 3,
				isBackward: true,
				repeats: 2,
				authorToken: '1',
			} )
		).toEqual( { start: 0, end: 3, blocked: false } );
	} );

	it( 'names the marker that stopped the run', () => {
		const deletion = [
			{
				type: 'core/suggestion-del',
				attributes: {
					'data-suggestion-id': '4',
					'data-author': '1',
				},
			},
		];
		expect(
			expandBufferedDeleteRun( {
				text: 'Xab',
				formats: [ deletion, undefined, undefined ],
				start: 2,
				end: 3,
				isBackward: true,
				repeats: 2,
				authorToken: '1',
			} )
		).toEqual( {
			start: 1,
			end: 3,
			blocked: true,
			refusal: {
				reason: 'own-marker',
				blocking: { id: '4', kind: 'del', authorId: '1' },
			},
		} );
	} );

	it( 'clamps at the value edge without reporting a block', () => {
		expect(
			expandBufferedDeleteRun( {
				text: 'ab',
				formats: [ undefined, undefined ],
				start: 1,
				end: 2,
				isBackward: true,
				repeats: 5,
			} )
		).toEqual( { start: 0, end: 2, blocked: false } );
	} );
} );

describe( 'isWithinOwnAddition', () => {
	beforeAll( () => {
		registerSuggestionFormat();
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
	} );

	const mark = ( type: string, author: string, text: string ) =>
		`<mark class="wp-suggestion-${ type }" data-suggestion-id="7" data-suggestion-type="${ type }" data-author="${ author }">${ text }</mark>`;

	it( 'is true for a character inside the author own addition', () => {
		// "Hi " + "tpyo" proposed by user 2; Backspace at the end targets "o".
		const value = RichTextData.fromHTMLString(
			`Hi ${ mark( 'add', '2', 'tpyo' ) }`
		);
		expect( isWithinOwnAddition( value, 6, 7, '2' ) ).toBe( true );
		expect( isWithinOwnAddition( value, 3, 7, '2' ) ).toBe( true );
	} );

	it( 'is false for another author addition', () => {
		const value = RichTextData.fromHTMLString(
			`Hi ${ mark( 'add', '3', 'tpyo' ) }`
		);
		expect( isWithinOwnAddition( value, 6, 7, '2' ) ).toBe( false );
	} );

	it( 'is false for a range reaching outside the addition', () => {
		const value = RichTextData.fromHTMLString(
			`Hi ${ mark( 'add', '2', 'tpyo' ) }`
		);
		expect( isWithinOwnAddition( value, 2, 7, '2' ) ).toBe( false );
	} );

	it( 'is false for a deletion marker, even the author own', () => {
		const value = RichTextData.fromHTMLString(
			`Hi ${ mark( 'del', '2', 'gone' ) }`
		);
		expect( isWithinOwnAddition( value, 6, 7, '2' ) ).toBe( false );
	} );

	it( 'is false for unmarked text', () => {
		const value = RichTextData.fromHTMLString( 'Hi there' );
		expect( isWithinOwnAddition( value, 6, 7, '2' ) ).toBe( false );
	} );
} );
