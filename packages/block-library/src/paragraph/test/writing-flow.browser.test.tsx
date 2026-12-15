import { afterEach, beforeEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';
import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { createBlock, unregisterBlockType } from '@wordpress/blocks';
import { useState } from '@wordpress/element';
import { registerFormatType, unregisterFormatType } from '@wordpress/rich-text';
import { unlock } from '../../lock-unlock';
import { init } from '..';
import { format, formatName } from '../../footnotes/format';

const {
	ExperimentalBlockCanvas: BlockCanvas,
	ExperimentalBlockEditorProvider: BlockEditorProvider,
} = unlock( blockEditorPrivateApis );

function TestEditor( {
	keepCaretInsideBlock,
	middleContent,
}: {
	keepCaretInsideBlock: boolean;
	middleContent: string;
} ) {
	const [ blocks, setBlocks ] = useState( () =>
		[ 'First block', middleContent, 'Last block' ].map( ( content ) =>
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
	registerFormatType( formatName, format );
} );
afterEach( async () => {
	await cleanup();
	unregisterBlockType( 'core/paragraph' );
	unregisterFormatType( formatName );
} );

async function focusMiddleBlock(
	keepCaretInsideBlock: boolean,
	middleContent = 'Middle block'
) {
	await render(
		<TestEditor
			keepCaretInsideBlock={ keepCaretInsideBlock }
			middleContent={ middleContent }
		/>
	);
	const middleBlock = page.getByText( 'Middle block', { exact: false } );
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

function getCaretOffset( paragraph: Element, selection: Selection ) {
	expect( selection.isCollapsed ).toBe( true );
	expect( paragraph.contains( selection.focusNode ) ).toBe( true );
	expect( paragraph.ownerDocument.activeElement ).toBe(
		paragraph.closest( '.block-editor-writing-flow' )
	);
	const range = paragraph.ownerDocument.createRange();
	range.selectNodeContents( paragraph );
	range.setEnd( selection.focusNode!, selection.focusOffset );
	return range.toString().length;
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

		expect( getCaretOffset( paragraph, selection ) ).toBe( offset );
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

test.each( [ 'ArrowRight', 'ArrowDown' ] )(
	'keeps %s inside a paragraph with a footnote',
	async ( key ) => {
		const { paragraph, selection } = await focusMiddleBlock(
			true,
			'Middle block <sup class="fn" data-fn="fn-test"><a href="#fn-test" id="fn-test-link">1</a></sup> ends here.'
		);
		const footnote = paragraph.querySelector( 'sup[data-fn] a' );
		expect( footnote ).toHaveAttribute( 'href', '#fn-test' );
		const end = paragraph.lastChild!;
		selection.collapse( end, end.textContent!.length );

		await userEvent.keyboard( `{${ key }}` );

		expect( getCaretOffset( paragraph, selection ) ).toBe(
			paragraph.textContent!.length
		);
	}
);

test.each( [
	[ 'ArrowUp', false, false ],
	[ 'ArrowUp', false, true ],
	[ 'ArrowDown', true, false ],
	[ 'ArrowDown', true, true ],
] )(
	'keeps %s on a selected word in the paragraph (atEnd: %s, reverse: %s)',
	async ( key, atEnd, reverse ) => {
		const { paragraph, selection } = await focusMiddleBlock(
			true,
			'Middle block starts here<br>last line ends here'
		);
		const line = atEnd ? paragraph.lastChild! : paragraph.firstChild!;
		selection.setBaseAndExtent(
			line,
			reverse ? 4 : 0,
			line,
			reverse ? 0 : 4
		);

		await userEvent.keyboard( `{${ key }}` );

		expect( getCaretOffset( paragraph, selection ) ).toBe(
			atEnd ? paragraph.textContent!.length : 0
		);
	}
);

test.each( [
	[ 'ArrowUp', false ],
	[ 'ArrowDown', true ],
] )(
	'moves %s to the paragraph edge on a single line',
	async ( key, atEnd ) => {
		const { paragraph, selection } = await focusMiddleBlock( true );
		selection.collapse( paragraph.firstChild, 5 );

		await userEvent.keyboard( `{${ key }}` );

		expect( getCaretOffset( paragraph, selection ) ).toBe(
			atEnd ? paragraph.textContent!.length : 0
		);
	}
);

test.each( [
	[ 'ArrowLeft', false ],
	[ 'ArrowRight', true ],
] )(
	'keeps word movement with %s inside the paragraph',
	async ( key, atEnd ) => {
		const { paragraph, selection } = await focusMiddleBlock( true );
		const offset = atEnd ? paragraph.textContent!.length : 0;
		selection.collapse( paragraph.firstChild, offset );
		const modifier = navigator.platform.includes( 'Mac' )
			? 'Alt'
			: 'Control';

		await userEvent.keyboard(
			`{${ modifier }>}{${ key }}{/${ modifier }}`
		);

		expect( getCaretOffset( paragraph, selection ) ).toBe( offset );
	}
);
