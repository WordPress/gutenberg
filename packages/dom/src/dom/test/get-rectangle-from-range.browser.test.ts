import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import getRectangleFromRange from '../get-rectangle-from-range';

describe( 'getRectangleFromRange', () => {
	let container: HTMLDivElement;

	beforeEach( () => {
		container = document.createElement( 'div' );
		document.body.appendChild( container );
	} );

	afterEach( () => {
		container.remove();
	} );

	function collapsedRange( node: Node, offset: number ) {
		const range = document.createRange();
		range.setStart( node, offset );
		range.collapse( true );
		return range;
	}

	// The caret rectangle the browser gives for a position in a text node.
	function caretBox( node: Node, offset: number ) {
		return collapsedRange( node, offset ).getClientRects()[ 0 ].toJSON();
	}

	function box( rect: DOMRect | null ) {
		return rect!.toJSON();
	}

	it( 'measures a position after the last child of an element at the end of its text', () => {
		container.innerHTML = '<div>wordpress.org</div>';
		const element = container.firstChild as HTMLDivElement;
		const range = collapsedRange( element, 1 );
		const mutations: MutationRecord[] = [];
		new window.MutationObserver( ( records ) =>
			mutations.push( ...records )
		).observe( element, { childList: true, subtree: true } );

		expect( range.getClientRects() ).toHaveLength( 0 );
		expect( box( getRectangleFromRange( range ) ) ).toEqual(
			caretBox( element.firstChild!, 13 )
		);
		expect( range.startContainer ).toBe( element );
		return Promise.resolve().then( () => {
			expect( mutations ).toEqual( [] );
		} );
	} );

	it( 'measures a position before the first child of an element at the start of its text', () => {
		container.innerHTML = '<div><em>abc</em>def</div>';
		const element = container.firstChild as HTMLDivElement;

		expect(
			box( getRectangleFromRange( collapsedRange( element, 0 ) ) )
		).toEqual( caretBox( element.querySelector( 'em' )!.firstChild!, 0 ) );
	} );

	it( 'measures a position after a line break at the start of the next line', () => {
		container.innerHTML = '<p>abc<br>def</p>';
		const paragraph = container.firstChild as HTMLParagraphElement;
		const nextLine = caretBox( paragraph.lastChild!, 0 );

		expect( nextLine.top ).toBeGreaterThan(
			caretBox( paragraph.firstChild!, 3 ).top
		);
		expect(
			box( getRectangleFromRange( collapsedRange( paragraph, 2 ) ) )
		).toEqual( nextLine );
	} );

	it( 'returns null for a position between texts on different lines', () => {
		container.innerHTML =
			'<p style="width: 3ch; font-family: monospace; overflow-wrap: anywhere;">abc<em>def</em></p>';
		const paragraph = container.firstChild as HTMLParagraphElement;

		expect(
			caretBox( paragraph.lastChild!.firstChild!, 0 ).top
		).toBeGreaterThan( caretBox( paragraph.firstChild!, 3 ).top );
		expect(
			getRectangleFromRange( collapsedRange( paragraph, 1 ) )
		).toBeNull();
	} );

	it( 'measures a position between texts on the same line', () => {
		container.innerHTML = '<p>abc<em>def</em></p>';
		const paragraph = container.firstChild as HTMLParagraphElement;

		expect(
			box( getRectangleFromRange( collapsedRange( paragraph, 1 ) ) )
		).toEqual( caretBox( paragraph.lastChild!.firstChild!, 0 ) );
	} );

	it( 'measures a position inside an empty inline element beside the text next to it', () => {
		container.innerHTML =
			'<p>﻿<span data-rich-text-placeholder="Type"></span></p>';
		const paragraph = container.firstChild as HTMLParagraphElement;
		const placeholder = paragraph.querySelector( 'span' )!;

		expect(
			box( getRectangleFromRange( collapsedRange( placeholder, 0 ) ) )
		).toEqual( caretBox( paragraph.firstChild!, 1 ) );
	} );

	it( 'measures a position inside a line break at the end of the text before it', () => {
		container.innerHTML = '<p>abc<br>def</p>';
		const paragraph = container.firstChild as HTMLParagraphElement;

		expect(
			box(
				getRectangleFromRange(
					collapsedRange( paragraph.querySelector( 'br' )!, 0 )
				)
			)
		).toEqual( caretBox( paragraph.firstChild!, 3 ) );
	} );

	it( 'measures a position before a line break on the line it ends, past an empty text node', () => {
		// Rich text renders an empty first line as an empty text node and a
		// line break, and the browser can put the caret between the two.
		container.innerHTML = '<p><br>def</p>';
		const paragraph = container.firstChild as HTMLParagraphElement;
		paragraph.insertBefore(
			document.createTextNode( '' ),
			paragraph.firstChild
		);
		const lineBreak = paragraph.querySelector( 'br' )!;
		const breakRange = document.createRange();
		breakRange.selectNode( lineBreak );
		const breakLine = breakRange.getClientRects()[ 0 ];

		const rect = getRectangleFromRange( collapsedRange( paragraph, 1 ) );

		expect( rect ).not.toBeNull();
		expect( rect!.top ).toBe( breakLine.top );
		expect( rect!.height ).toBe( breakLine.height );
		expect( rect!.top ).toBeLessThan(
			caretBox( paragraph.lastChild!, 0 ).top
		);
	} );

	it( 'measures a position in an empty text node after a format at the end of that format', () => {
		// The browser can hit-test the end of a line into the empty text node
		// that rich text renders after a format.
		container.innerHTML = '<p>abc<strong>def</strong></p>';
		const paragraph = container.firstChild as HTMLParagraphElement;
		const emptyText = document.createTextNode( '' );
		paragraph.appendChild( emptyText );
		const formatText = paragraph.querySelector( 'strong' )!.firstChild!;

		expect(
			box( getRectangleFromRange( collapsedRange( emptyText, 0 ) ) )
		).toEqual( caretBox( formatText, 3 ) );
	} );

	it( 'measures a position in an empty text node before a line break on the line it ends', () => {
		container.innerHTML = '<p><br>def</p>';
		const paragraph = container.firstChild as HTMLParagraphElement;
		const emptyText = document.createTextNode( '' );
		paragraph.insertBefore( emptyText, paragraph.firstChild );
		const breakRange = document.createRange();
		breakRange.selectNode( paragraph.querySelector( 'br' )! );

		const rect = getRectangleFromRange( collapsedRange( emptyText, 0 ) );

		expect( rect!.top ).toBe( breakRange.getClientRects()[ 0 ].top );
		expect( rect!.top ).toBeLessThan(
			caretBox( paragraph.lastChild!, 0 ).top
		);
	} );

	it( 'measures a position before the line break of an empty paragraph', () => {
		container.innerHTML = '<p><br></p>';
		const paragraph = container.firstChild as HTMLParagraphElement;
		const breakRange = document.createRange();
		breakRange.selectNode( paragraph.firstChild! );

		expect(
			getRectangleFromRange( collapsedRange( paragraph, 0 ) )!.top
		).toBe( breakRange.getClientRects()[ 0 ].top );
		expect( paragraph.innerHTML ).toBe( '<br>' );
	} );

	it( 'returns null for a position with no text on either side', () => {
		container.innerHTML = '<p><br></p>';
		const paragraph = container.firstChild as HTMLParagraphElement;

		expect(
			getRectangleFromRange( collapsedRange( paragraph, 1 ) )
		).toBeNull();
		expect( paragraph.innerHTML ).toBe( '<br>' );
	} );
} );
