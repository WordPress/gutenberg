import { afterEach, beforeEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';
import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { createBlock, unregisterBlockType } from '@wordpress/blocks';
import { useState } from '@wordpress/element';
import { unlock } from '../../lock-unlock';
import { init } from '..';

const {
	ExperimentalBlockCanvas: BlockCanvas,
	ExperimentalBlockEditorProvider: BlockEditorProvider,
} = unlock( blockEditorPrivateApis );

function TestEditor( {
	keepCaretInsideBlock,
}: {
	keepCaretInsideBlock: boolean;
} ) {
	const [ blocks, setBlocks ] = useState( () =>
		[ 'First block', 'Middle block', 'Last block' ].map( ( content ) =>
			createBlock( 'core/paragraph', { content } )
		)
	);

	return (
		<BlockEditorProvider
			value={ blocks }
			onInput={ setBlocks }
			onChange={ setBlocks }
			settings={ { keepCaretInsideBlock } }
		>
			<BlockCanvas height="320px" shouldIframe={ false } />
		</BlockEditorProvider>
	);
}

beforeEach( () => {
	init();
} );
afterEach( async () => {
	await cleanup();
	unregisterBlockType( 'core/paragraph' );
} );

async function focusMiddleBlock( keepCaretInsideBlock: boolean ) {
	await render(
		<TestEditor keepCaretInsideBlock={ keepCaretInsideBlock } />
	);
	const middleBlock = page.getByText( 'Middle block', { exact: true } );
	await middleBlock.click();
	const paragraph = middleBlock.element();

	const canvas = paragraph.closest( '.block-editor-writing-flow' );
	expect( canvas ).not.toBeNull();
	await expect
		.poll( () => paragraph.ownerDocument.activeElement )
		.toBe( canvas );
	expect( canvas ).toHaveAttribute( 'contenteditable', 'true' );

	return {
		paragraph,
		selection: paragraph.ownerDocument.getSelection()!,
	};
}

test.each( [
	[ 'ArrowLeft', false ],
	[ 'ArrowRight', true ],
	[ 'ArrowUp', false ],
	[ 'ArrowDown', true ],
] )(
	'keeps %s inside the current paragraph at its boundary',
	async ( key, atEnd ) => {
		const { paragraph, selection } = await focusMiddleBlock( true );
		const offset = atEnd ? paragraph.textContent!.length : 0;

		selection.collapse( paragraph.firstChild, offset );
		expect( selection.anchorNode ).toBe( paragraph.firstChild );
		await userEvent.keyboard( `{${ key }}` );

		expect( selection.anchorNode ).toBe( paragraph.firstChild );
		expect( selection.anchorOffset ).toBe( offset );
	}
);

test( 'can move the caret within the paragraph with containment enabled', async () => {
	const { paragraph, selection } = await focusMiddleBlock( true );
	selection.collapse( paragraph.firstChild, 0 );

	await userEvent.keyboard( '{ArrowRight}' );

	expect( selection.anchorNode ).toBe( paragraph.firstChild );
	expect( selection.anchorOffset ).toBe( 1 );
} );

test( 'can move into the next paragraph with containment disabled', async () => {
	const { paragraph, selection } = await focusMiddleBlock( false );
	selection.collapse( paragraph.firstChild, paragraph.textContent!.length );

	await userEvent.keyboard( '{ArrowRight}' );

	const nextParagraph = page
		.getByText( 'Last block', { exact: true } )
		.element();
	expect( nextParagraph.contains( selection.anchorNode ) ).toBe( true );
} );
