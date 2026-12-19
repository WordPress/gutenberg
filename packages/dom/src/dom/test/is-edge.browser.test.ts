import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import isVerticalEdge from '../is-vertical-edge';
import isHorizontalEdge from '../is-horizontal-edge';

describe( 'isVerticalEdge and isHorizontalEdge', () => {
	let container: HTMLDivElement;

	beforeEach( () => {
		container = document.createElement( 'div' );
		document.body.appendChild( container );
	} );

	afterEach( () => {
		container.remove();
	} );

	function setCaret( node: Node, offset: number ) {
		const range = document.createRange();
		range.setStart( node, offset );
		range.collapse( true );
		const selection = container.ownerDocument.defaultView!.getSelection()!;
		selection.removeAllRanges();
		selection.addRange( range );
	}

	it( 'detects vertical edges along a single vertical-rl line', () => {
		container.innerHTML =
			'<p contenteditable="true" style="writing-mode: vertical-rl;">Lorem ipsum</p>';
		const p = container.firstChild as HTMLParagraphElement;
		const textNode = p.firstChild as Text;

		// At the start (top) of the vertical line.
		setCaret( textNode, 0 );
		expect( isVerticalEdge( p, true ) ).toBe( true );
		expect( isVerticalEdge( p, false ) ).toBe( false );

		// In the middle of the vertical line.
		setCaret( textNode, 5 );
		expect( isVerticalEdge( p, true ) ).toBe( false );
		expect( isVerticalEdge( p, false ) ).toBe( false );

		// At the end (bottom) of the vertical line.
		setCaret( textNode, textNode.length );
		expect( isVerticalEdge( p, true ) ).toBe( false );
		expect( isVerticalEdge( p, false ) ).toBe( true );
	} );

	it( 'detects vertical edges for Japanese text in vertical-rl', () => {
		container.innerHTML =
			'<p contenteditable="true" style="writing-mode: vertical-rl;">あいうえお</p>';
		const p = container.firstChild as HTMLParagraphElement;
		const textNode = p.firstChild as Text;

		setCaret( textNode, 0 );
		expect( isVerticalEdge( p, true ) ).toBe( true );
		expect( isVerticalEdge( p, false ) ).toBe( false );

		setCaret( textNode, 2 );
		expect( isVerticalEdge( p, true ) ).toBe( false );
		expect( isVerticalEdge( p, false ) ).toBe( false );

		setCaret( textNode, textNode.length );
		expect( isVerticalEdge( p, true ) ).toBe( false );
		expect( isVerticalEdge( p, false ) ).toBe( true );
	} );

	it( 'detects horizontal and vertical edges across multiple lines in vertical-rl', () => {
		container.innerHTML =
			'<p contenteditable="true" style="writing-mode: vertical-rl;">first<br>second</p>';
		const p = container.firstChild as HTMLParagraphElement;
		const firstLine = p.firstChild as Text;
		const secondLine = p.lastChild as Text;

		// First line (rightmost in vertical-rl): at right edge, not left edge.
		setCaret( firstLine, 0 );
		expect( isHorizontalEdge( p, false ) ).toBe( true );
		expect( isHorizontalEdge( p, true ) ).toBe( false );
		expect( isVerticalEdge( p, true ) ).toBe( true );
		expect( isVerticalEdge( p, false ) ).toBe( false );

		// End of first line: not at bottom edge because second line follows to the left.
		setCaret( firstLine, firstLine.length );
		expect( isVerticalEdge( p, false ) ).toBe( false );

		// Second line (leftmost in vertical-rl): at left edge, not right edge.
		setCaret( secondLine, 0 );
		expect( isHorizontalEdge( p, true ) ).toBe( true );
		expect( isHorizontalEdge( p, false ) ).toBe( false );
		// Start of second line: not at top edge because first line precedes to the right.
		expect( isVerticalEdge( p, true ) ).toBe( false );

		// End of second line: at bottom edge.
		setCaret( secondLine, secondLine.length );
		expect( isVerticalEdge( p, false ) ).toBe( true );
	} );

	it( 'detects horizontal and vertical edges across multiple lines in vertical-lr', () => {
		container.innerHTML =
			'<p contenteditable="true" style="writing-mode: vertical-lr;">first<br>second</p>';
		const p = container.firstChild as HTMLParagraphElement;
		const firstLine = p.firstChild as Text;
		const secondLine = p.lastChild as Text;

		// First line (leftmost in vertical-lr): at left edge, not right edge.
		setCaret( firstLine, 0 );
		expect( isHorizontalEdge( p, true ) ).toBe( true );
		expect( isHorizontalEdge( p, false ) ).toBe( false );
		expect( isVerticalEdge( p, true ) ).toBe( true );
		expect( isVerticalEdge( p, false ) ).toBe( false );

		// End of second line (rightmost in vertical-lr): at right and bottom edges.
		setCaret( secondLine, secondLine.length );
		expect( isHorizontalEdge( p, false ) ).toBe( true );
		expect( isHorizontalEdge( p, true ) ).toBe( false );
		expect( isVerticalEdge( p, false ) ).toBe( true );
		expect( isVerticalEdge( p, true ) ).toBe( false );
	} );

	it( 'detects bottom edge on a shorter trailing line and padded container in vertical-rl', () => {
		container.innerHTML =
			'<p contenteditable="true" style="writing-mode: vertical-rl; padding: 20px;">a much longer first vertical line<br>short</p>';
		const p = container.firstChild as HTMLParagraphElement;
		const secondLine = p.lastChild as Text;

		setCaret( secondLine, 2 );
		expect( isVerticalEdge( p, false ) ).toBe( false );

		setCaret( secondLine, secondLine.length );
		expect( isVerticalEdge( p, false ) ).toBe( true );
	} );

	it( 'preserves standard horizontal-tb edge detection', () => {
		container.innerHTML = '<p contenteditable="true">first<br>second</p>';
		const p = container.firstChild as HTMLParagraphElement;
		const firstLine = p.firstChild as Text;
		const secondLine = p.lastChild as Text;

		setCaret( firstLine, 0 );
		expect( isVerticalEdge( p, true ) ).toBe( true );
		expect( isVerticalEdge( p, false ) ).toBe( false );
		expect( isHorizontalEdge( p, true ) ).toBe( true );
		expect( isHorizontalEdge( p, false ) ).toBe( false );

		setCaret( secondLine, secondLine.length );
		expect( isVerticalEdge( p, true ) ).toBe( false );
		expect( isVerticalEdge( p, false ) ).toBe( true );
		expect( isHorizontalEdge( p, true ) ).toBe( false );
		expect( isHorizontalEdge( p, false ) ).toBe( true );
	} );
} );
