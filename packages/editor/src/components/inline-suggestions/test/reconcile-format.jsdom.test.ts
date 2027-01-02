import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	RichTextData,
	registerFormatType,
	unregisterFormatType,
	store as richTextStore,
} from '@wordpress/rich-text';
import { select } from '@wordpress/data';
import {
	analyzeFormatEdit,
	findAdditionFormatting,
	planFormatMarkers,
	applyFormatPlan,
} from '../reconcile-format';
import {
	registerSuggestionFormat,
	findSuggestionRange,
	unregisterSuggestionFormats,
} from '../format';

const getFormatType = ( name: string ) =>
	( select( richTextStore as any ) as any ).getFormatType( name );

const rtd = ( html: string ) => RichTextData.fromHTMLString( html );

// A pending `format` marker authored by user 7, wrapping the given inner HTML.
const formatMark = ( id: number | string, inner: string ) =>
	`<mark class="wp-suggestion-format" data-suggestion-id="${ id }" data-suggestion-type="format" data-author="7">${ inner }</mark>`;

beforeAll( () => {
	registerSuggestionFormat();
	if ( ! getFormatType( 'test/bold' ) ) {
		registerFormatType( 'test/bold', {
			title: 'Bold',
			tagName: 'strong',
			className: null,
			edit: () => null,
		} as any );
	}
	if ( ! getFormatType( 'test/link' ) ) {
		registerFormatType( 'test/link', {
			title: 'Link',
			tagName: 'a',
			className: null,
			attributes: { href: 'href' },
			edit: () => null,
		} as any );
	}
} );

afterAll( () => {
	unregisterSuggestionFormats();
	[ 'test/bold', 'test/link' ].forEach( ( name ) => {
		if ( getFormatType( name ) ) {
			unregisterFormatType( name );
		}
	} );
} );

describe( 'analyzeFormatEdit', () => {
	it( 'detects a change to an attribute the format does not declare', () => {
		expect(
			analyzeFormatEdit(
				rtd( 'a <strong style="color:red">word</strong>' ),
				rtd( 'a <strong style="color:blue">word</strong>' )
			)
		).toEqual( { start: 2, end: 6 } );
	} );

	it( 'returns null when nothing changed', () => {
		expect(
			analyzeFormatEdit( rtd( 'Hello world' ), rtd( 'Hello world' ) )
		).toBeNull();
	} );

	it( 'returns null when the text itself changed (that is a text edit)', () => {
		expect(
			analyzeFormatEdit( rtd( 'Hello world' ), rtd( 'Hello there' ) )
		).toBeNull();
	} );

	it( 'returns null for non-rich values', () => {
		expect( analyzeFormatEdit( null, undefined ) ).toBeNull();
		expect( analyzeFormatEdit( 42, {} ) ).toBeNull();
	} );

	it( 'detects a run that gained a format (bold applied to "world")', () => {
		// "Hello " is 6 chars; "world" spans [6, 11).
		expect(
			analyzeFormatEdit(
				rtd( 'Hello world' ),
				rtd( 'Hello <strong>world</strong>' )
			)
		).toEqual( { start: 6, end: 11 } );
	} );

	it( 'detects a run that lost a format (bold removed)', () => {
		expect(
			analyzeFormatEdit(
				rtd( 'Hello <strong>world</strong>' ),
				rtd( 'Hello world' )
			)
		).toEqual( { start: 6, end: 11 } );
	} );

	it( 'detects a link applied over a run', () => {
		expect(
			analyzeFormatEdit(
				rtd( 'see docs' ),
				rtd( 'see <a href="https://w.org">docs</a>' )
			)
		).toEqual( { start: 4, end: 8 } );
	} );

	it( 'detects a changed format attribute (href edited) on the same run', () => {
		expect(
			analyzeFormatEdit(
				rtd( 'see <a href="https://a.test">docs</a>' ),
				rtd( 'see <a href="https://b.test">docs</a>' )
			)
		).toEqual( { start: 4, end: 8 } );
	} );

	it( 'ignores the suggestion marker itself (no false positive)', () => {
		const marked = rtd(
			'Hello <mark class="wp-suggestion-del" data-suggestion-id="1" data-suggestion-type="del">world</mark>'
		);
		expect( analyzeFormatEdit( marked, marked ) ).toBeNull();
	} );
} );

describe( 'planFormatMarkers', () => {
	it( 'plans a format change as kind "format" with the range and before/after HTML', () => {
		const plan = planFormatMarkers(
			rtd( 'Hello world' ),
			rtd( 'Hello <strong>world</strong>' )
		);
		expect( plan.kind ).toBe( 'format' );
		expect( plan.range ).toEqual( { start: 6, end: 11 } );
		// The original run (for reject) is plain; the proposed run is bold.
		expect( plan.beforeHTML ).toBe( 'world' );
		expect( plan.afterHTML ).toBe( '<strong>world</strong>' );
	} );

	it( 'returns kind "none" when there is no format change', () => {
		expect(
			planFormatMarkers( rtd( 'Hello world' ), rtd( 'Hello world' ) )
		).toEqual( { kind: 'none' } );
	} );

	it( 'plans a change inside an unauthored addition as a suggestion', () => {
		const prev = rtd(
			'Hello <mark class="wp-suggestion-add" data-suggestion-id="1" data-suggestion-type="add">world</mark>'
		);
		const next = rtd(
			'Hello <mark class="wp-suggestion-add" data-suggestion-id="1" data-suggestion-type="add"><strong>world</strong></mark>'
		);
		expect( planFormatMarkers( prev, next ) ).toMatchObject( {
			kind: 'format',
			indices: [ 6, 7, 8, 9, 10 ],
		} );
	} );

	it( "extends the suggester's own format marker on a second toggle", () => {
		const prev = rtd(
			`Hello ${ formatMark( 1, '<strong>world</strong>' ) }`
		);
		const next = rtd(
			`Hello ${ formatMark( 1, '<strong><em>world</em></strong>' ) }`
		);
		const plan = planFormatMarkers( prev, next, { authorId: 7 } );
		expect( plan.kind ).toBe( 'format' );
		expect( plan.extendsId ).toBe( '1' );
		expect( plan.range ).toEqual( { start: 6, end: 11 } );
		// The proposed run is captured without the marker wrapper, and the
		// original stays on the existing note rather than being recaptured
		// from the already-suggested run.
		expect( plan.afterHTML ).toBe( '<strong><em>world</em></strong>' );
		expect( plan.beforeHTML ).toBeUndefined();
	} );

	it( "stacks a second suggestion on another author's marker", () => {
		const prev = rtd(
			`Hello ${ formatMark( 1, '<strong>world</strong>' ) }`
		);
		const next = rtd(
			`Hello ${ formatMark( 1, '<strong><em>world</em></strong>' ) }`
		);
		const stacked = {
			kind: 'format',
			indices: [ 6, 7, 8, 9, 10 ],
			beforeHTML: '<strong>world</strong>',
			afterHTML: '<strong><em>world</em></strong>',
		};
		const plan = planFormatMarkers( prev, next, { authorId: 9 } );
		expect( plan ).toMatchObject( stacked );
		expect( plan.extendsId ).toBeUndefined();
		expect( plan.delta ).toHaveLength( 1 );
		expect( plan.delta![ 0 ] ).toMatchObject( {
			offset: 0,
			length: 5,
			removed: [],
		} );
		expect( plan.delta![ 0 ].added ).toHaveLength( 1 );
		// And with no author at all (anonymous edit) it stacks too.
		expect( planFormatMarkers( prev, next ) ).toMatchObject( stacked );
	} );

	it( 'opens a second suggestion when the toggle spills past the marker', () => {
		const prev = rtd( `Hello ${ formatMark( 1, 'world' ) }` );
		const next = rtd(
			`<strong>Hello ${ formatMark( 1, 'world' ) }</strong>`
		);
		const plan = planFormatMarkers( prev, next, { authorId: 7 } );
		expect( plan.kind ).toBe( 'format' );
		expect( plan.extendsId ).toBeUndefined();
		expect( plan.indices ).toHaveLength( 11 );
	} );

	it( 'does not extend over text the author added to the run since', () => {
		/*
		 * The addition is newer than the formatting suggestion, so the
		 * original its note recorded lacks that text. The toggle opens a
		 * second suggestion over the whole run.
		 */
		const nested =
			'<mark class="wp-suggestion-add" data-suggestion-id="2" data-suggestion-type="add" data-author="7">XX</mark>';
		const prev = rtd(
			`Hello ${ formatMark( 1, `<strong>wor${ nested }ld</strong>` ) }`
		);
		const next = rtd(
			`Hello ${ formatMark(
				1,
				`<strong><em>wor${ nested }ld</em></strong>`
			) }`
		);
		const plan = planFormatMarkers( prev, next, { authorId: 7 } );
		expect( plan.kind ).toBe( 'format' );
		expect( plan.extendsId ).toBeUndefined();
		expect( plan.indices ).toEqual( [ 6, 7, 8, 9, 10, 11, 12 ] );
	} );

	it( 'extends a format marker that sits in the author own addition', () => {
		const added = ( inner: string ) =>
			`<mark class="wp-suggestion-add" data-suggestion-id="1" data-suggestion-type="add" data-author="7">${ inner }</mark>`;
		const prev = rtd(
			`Hello ${ added( formatMark( 2, '<strong>world</strong>' ) ) }`
		);
		const next = rtd(
			`Hello ${ added(
				formatMark( 2, '<strong><em>world</em></strong>' )
			) }`
		);
		const plan = planFormatMarkers( prev, next, { authorId: 7 } );
		expect( plan ).toMatchObject( {
			kind: 'format',
			extendsId: '2',
			range: { start: 6, end: 11 },
			runText: 'world',
		} );
	} );

	it( "does not extend a format marker inside someone else's addition", () => {
		const added = ( inner: string ) =>
			`<mark class="wp-suggestion-add" data-suggestion-id="1" data-suggestion-type="add" data-author="9">${ inner }</mark>`;
		const prev = rtd(
			`Hello ${ added( formatMark( 2, '<strong>world</strong>' ) ) }`
		);
		const next = rtd(
			`Hello ${ added(
				formatMark( 2, '<strong><em>world</em></strong>' )
			) }`
		);
		const plan = planFormatMarkers( prev, next, { authorId: 7 } );
		expect( plan.kind ).toBe( 'format' );
		expect( plan.extendsId ).toBeUndefined();
	} );

	it( 'reports the run text so the caller can check it against the note', () => {
		// A reject restores the note's recorded original over the marker's whole
		// span, so the caller has to be able to tell the two still cover the
		// same characters.
		const prev = rtd(
			`Hello ${ formatMark( 1, '<strong>world</strong>' ) }`
		);
		const next = rtd(
			`Hello ${ formatMark( 1, '<strong><em>world</em></strong>' ) }`
		);
		const plan = planFormatMarkers( prev, next, { authorId: 7 } );
		expect( plan.runText ).toBe( 'world' );
	} );

	it( 'plans formatting of the author own addition as its own suggestion', () => {
		const prev = rtd(
			'Hello <mark class="wp-suggestion-add" data-suggestion-id="1" data-suggestion-type="add" data-author="7">world</mark>'
		);
		const next = rtd(
			'Hello <mark class="wp-suggestion-add" data-suggestion-id="1" data-suggestion-type="add" data-author="7"><strong>world</strong></mark>'
		);
		const plan = planFormatMarkers( prev, next, { authorId: 7 } );
		expect( plan ).toMatchObject( {
			kind: 'format',
			range: { start: 6, end: 11 },
			indices: [ 6, 7, 8, 9, 10 ],
			beforeHTML: 'world',
			afterHTML: '<strong>world</strong>',
		} );
		expect( plan.extendsId ).toBeUndefined();
		// The marker nests in the addition, which stays one run.
		expect(
			applyFormatPlan( next, plan, { id: 2, authorId: 7 } ).toHTMLString()
		).toMatch(
			/^Hello <mark [^>]*wp-suggestion-add[^>]*><mark [^>]*wp-suggestion-format[^>]*><strong>world<\/strong><\/mark><\/mark>$/
		);
	} );
} );

describe( 'applyFormatPlan', () => {
	it( 'returns the value unchanged for a non-format plan or missing id', () => {
		const next = rtd( 'Hello <strong>world</strong>' );
		expect( applyFormatPlan( next, { kind: 'none' } ) ).toBe( next );
		expect(
			applyFormatPlan( next, {
				kind: 'format',
				range: { start: 6, end: 11 },
			} )
		).toBe( next );
	} );

	it( 'wraps the reformatted run in a single format marker (no duplication)', () => {
		const prev = rtd( 'Hello world' );
		const next = rtd( 'Hello <strong>world</strong>' );
		const plan = planFormatMarkers( prev, next );
		const result = applyFormatPlan( next, plan, { id: 10, authorId: 7 } );

		// One marker, resolving to the reformatted run.
		expect( findSuggestionRange( result, 10 ) ).toEqual( {
			start: 6,
			end: 11,
		} );

		const html = result.toHTMLString();
		expect( html ).toContain( 'data-suggestion-type="format"' );
		expect( html ).toContain( 'data-suggestion-id="10"' );
		expect( html ).toContain( 'data-author="7"' );
		// The proposed formatting is carried in place; the text appears once.
		expect( html ).toContain( '<strong>' );
		expect( html.match( /world/g ) ).toHaveLength( 1 );
	} );

	it( 'keeps the extended marker whole, with its original id and author', () => {
		const prev = rtd(
			`Hello ${ formatMark( 1, '<strong>world</strong>' ) }`
		);
		const next = rtd(
			`Hello ${ formatMark( 1, '<strong><em>world</em></strong>' ) }`
		);
		const plan = planFormatMarkers( prev, next, { authorId: 7 } );
		const result = applyFormatPlan( next, plan );

		expect( findSuggestionRange( result, 1 ) ).toEqual( {
			start: 6,
			end: 11,
		} );
		const html = result.toHTMLString();
		expect( html.match( /<mark/g ) ).toHaveLength( 1 );
		expect( html ).toContain( 'data-suggestion-id="1"' );
		expect( html ).toContain( 'data-author="7"' );
		expect( html ).toContain( '<strong>' );
		expect( html ).toContain( '<em>' );
		expect( html.match( /world/g ) ).toHaveLength( 1 );
	} );

	it( 'wraps the marker around the run’s own formatting', () => {
		const prev = rtd( 'Hello world' );
		const next = rtd( 'Hello <strong>world</strong>' );
		const plan = planFormatMarkers( prev, next );
		const result = applyFormatPlan( next, plan, { id: 10, authorId: 7 } );

		// The front end replaces the marker's whole span with the original
		// run, so the proposed formatting has to sit inside it.
		expect( result.toHTMLString() ).toBe(
			rtd(
				`Hello ${ formatMark( 10, '<strong>world</strong>' ) }`
			).toHTMLString()
		);
	} );

	it( 'keeps one marker over a run with mixed formatting', () => {
		const prev = rtd( 'Hello <em>wor</em>ld' );
		const next = rtd( 'Hello <strong><em>wor</em>ld</strong>' );
		const plan = planFormatMarkers( prev, next );
		const result = applyFormatPlan( next, plan, { id: 11, authorId: 7 } );

		const html = result.toHTMLString();
		expect( html.match( /<mark/g ) ).toHaveLength( 1 );
		expect( findSuggestionRange( result, 11 ) ).toEqual( {
			start: 6,
			end: 11,
		} );
	} );

	it( 'preserves a link (format attributes) in the marked run', () => {
		const prev = rtd( 'see docs' );
		const next = rtd( 'see <a href="https://w.org">docs</a>' );
		const plan = planFormatMarkers( prev, next );
		const result = applyFormatPlan( next, plan, { id: 4 } );
		const html = result.toHTMLString();
		expect( html ).toContain( 'href="https://w.org"' );
		expect( html ).toContain( 'data-suggestion-type="format"' );
		expect( html.match( /docs/g ) ).toHaveLength( 1 );
	} );
} );

describe( 'findAdditionFormatting', () => {
	const addMark = ( id: number | string, inner: string ) =>
		`<mark class="wp-suggestion-add" data-suggestion-id="${ id }" data-suggestion-type="add" data-author="7">${ inner }</mark>`;

	it( 'reports the formatting given to an addition', () => {
		expect(
			findAdditionFormatting(
				rtd( `Hello${ addMark( 5, '<strong> world</strong>' ) }` ),
				5
			)
		).toEqual( {
			beforeHTML: ' world',
			afterHTML: '<strong> world</strong>',
		} );
	} );

	it( 'reports nothing for an unformatted addition', () => {
		expect(
			findAdditionFormatting(
				rtd( `Hello${ addMark( 5, ' world' ) }` ),
				5
			)
		).toBeNull();
	} );

	it( 'reads an addition typed into a formatted run as unchanged', () => {
		expect(
			findAdditionFormatting(
				rtd( `<strong>Hello${ addMark( 5, ' world' ) }</strong>` ),
				5
			)
		).toEqual( {
			beforeHTML: '<strong> world</strong>',
			afterHTML: '<strong> world</strong>',
		} );
	} );

	it( 'leaves out text under a pending formatting suggestion', () => {
		expect(
			findAdditionFormatting(
				rtd(
					`Hello${ addMark(
						5,
						formatMark( 6, '<strong> world</strong>' )
					) }`
				),
				5
			)
		).toBeNull();
	} );

	it( 'reports nothing once the marker is gone', () => {
		expect( findAdditionFormatting( rtd( 'Hello world' ), 5 ) ).toBeNull();
	} );
} );
