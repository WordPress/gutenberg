import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error Vite loads the stylesheet in browser tests, which TypeScript cannot resolve.
import '../content.scss';

afterEach( () => {
	document.body.replaceChildren();
} );

function createOutlineModeBlock( child: HTMLElement ): HTMLDivElement {
	const root = document.createElement( 'div' );
	root.className = 'is-outline-mode';

	const block = document.createElement( 'div' );
	block.className = 'block-editor-block-list__block is-selected';
	block.append( child );
	root.append( block );
	document.body.append( root );

	return block;
}

describe( 'outline mode selection border', () => {
	it( 'hides the selection outline when a nested editable field has focus', () => {
		const editable = document.createElement( 'a' );
		editable.contentEditable = 'true';
		editable.className = 'rich-text';
		editable.textContent = 'Read more';

		const block = createOutlineModeBlock( editable );

		expect( getComputedStyle( block, '::after' ).outlineStyle ).toBe(
			'solid'
		);

		editable.focus();

		expect( editable ).toHaveFocus();
		expect( getComputedStyle( block, '::after' ).outlineStyle ).toBe(
			'none'
		);

		editable.blur();

		expect( getComputedStyle( block, '::after' ).outlineStyle ).toBe(
			'solid'
		);
	} );

	it( 'keeps the selection outline when a nested non-editable element has focus', () => {
		const nonEditable = document.createElement( 'a' );
		nonEditable.contentEditable = 'false';
		nonEditable.tabIndex = 0;
		nonEditable.textContent = 'Read more';

		const block = createOutlineModeBlock( nonEditable );

		nonEditable.focus();

		expect( nonEditable ).toHaveFocus();
		expect( getComputedStyle( block, '::after' ).outlineStyle ).toBe(
			'solid'
		);
	} );
} );
