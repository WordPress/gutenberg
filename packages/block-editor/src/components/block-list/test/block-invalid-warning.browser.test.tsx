import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import {
	parse,
	registerBlockType,
	serialize,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Block, BlockEditProps } from '@wordpress/blocks';
import { useStateWithHistory } from '@wordpress/compose';
import { select } from '@wordpress/data';
import { ExperimentalBlockCanvas as BlockCanvas } from '../../block-canvas';
import InnerBlocks from '../../inner-blocks';
import { BlockEditorProvider } from '../../provider';
import RichText from '../../rich-text';
import { useBlockProps } from '../use-block-props';
import { store as blockEditorStore } from '../../../store';

type ContainerAttributes = { templateLock?: 'all' | 'insert' | 'contentOnly' };
type ItemAttributes = { content: string; size?: string };

function registerTestBlocks() {
	registerBlockType< ContainerAttributes >( 'test/container', {
		apiVersion: 3,
		title: 'Container',
		category: 'design',
		attributes: { templateLock: { type: 'string' } },
		supports: { className: false },
		edit: function Edit( {
			attributes,
		}: BlockEditProps< ContainerAttributes > ) {
			return (
				<div { ...useBlockProps() }>
					<InnerBlocks templateLock={ attributes.templateLock } />
				</div>
			);
		},
		save: () => (
			<div>
				<InnerBlocks.Content />
			</div>
		),
	} );
	registerBlockType< ItemAttributes >( 'test/item', {
		apiVersion: 3,
		title: 'Item',
		category: 'text',
		attributes: {
			content: {
				type: 'string',
				source: 'html',
				selector: 'p',
				role: 'content',
			},
			size: { type: 'string', default: 'medium' },
		},
		supports: { className: false },
		edit: function Edit( {
			attributes,
			setAttributes,
		}: BlockEditProps< ItemAttributes > ) {
			return (
				<RichText
					{ ...useBlockProps() }
					identifier="content"
					tagName="p"
					value={ attributes.content }
					onChange={ ( content: string ) =>
						setAttributes( { content } )
					}
				/>
			);
		},
		save: ( { attributes } ) => (
			<RichText.Content tagName="p" value={ attributes.content } />
		),
	} );
}

const INVALID_ITEM =
	'<!-- wp:test/item -->\n<p data-test="test">Hello</p>\n<!-- /wp:test/item -->';
const RECOVERED_ITEM =
	'<!-- wp:test/item -->\n<p>Hello</p>\n<!-- /wp:test/item -->';

function inContainer( content: string, templateLock?: string ) {
	const attributes = templateLock
		? `${ JSON.stringify( { templateLock } ) } `
		: '';
	return `<!-- wp:test/container ${ attributes }-->\n<div>${ content }</div>\n<!-- /wp:test/container -->`;
}

function Editor( {
	content,
	settings,
}: {
	content: string;
	settings?: Record< string, unknown >;
} ) {
	const { value, setValue, undo, redo, hasUndo } = useStateWithHistory<
		Block[]
	>( parse( content ) );
	return (
		<>
			<button onClick={ undo } disabled={ ! hasUndo }>
				Undo
			</button>
			<button onClick={ redo }>Redo</button>
			<BlockEditorProvider
				value={ value }
				onInput={ ( blocks: Block[] ) => setValue( blocks, true ) }
				onChange={ ( blocks: Block[] ) => setValue( blocks, false ) }
				settings={ settings }
				useSubRegistry={ false }
			>
				<BlockCanvas height="100%" shouldIframe={ false } />
			</BlockEditorProvider>
		</>
	);
}

const getContent = () => serialize( select( blockEditorStore ).getBlocks() );

const getRecoveryButton = () =>
	page.getByRole( 'button', { name: 'Attempt recovery' } );

// Parsing an invalid block logs why it is invalid.
function expectValidationLogs() {
	expect( console ).toHaveWarned();
	expect( console ).toHaveErrored();
}

describe( 'BlockInvalidWarning', () => {
	beforeEach( registerTestBlocks );

	afterEach( () => {
		unregisterBlockType( 'test/container' );
		unregisterBlockType( 'test/item' );
		expectValidationLogs();
	} );

	test.each( [ undefined, 'all', 'insert', 'contentOnly' ] )(
		'recovers an inner block when the template lock is %s',
		async ( templateLock ) => {
			await render(
				<Editor content={ inContainer( INVALID_ITEM, templateLock ) } />
			);
			expect( getContent() ).toBe(
				inContainer( INVALID_ITEM, templateLock )
			);

			await userEvent.click( getRecoveryButton() );

			await expect
				.poll( getContent )
				.toBe( inContainer( RECOVERED_ITEM, templateLock ) );
		}
	);

	test( 'recovers a root block and keeps its inner blocks when the editor has a template lock', async () => {
		await render(
			<Editor
				content={ inContainer( RECOVERED_ITEM ).replace(
					'<div>',
					'<div data-test="test">'
				) }
				settings={ { templateLock: 'all' } }
			/>
		);

		await userEvent.click( getRecoveryButton() );

		await expect
			.element( page.getByRole( 'document', { name: 'Block: Item' } ) )
			.toHaveTextContent( 'Hello' );
		expect( getContent() ).toBe( inContainer( RECOVERED_ITEM ) );
	} );

	test.each( [ undefined, 'all', 'insert', 'contentOnly' ] )(
		'selects and focuses the recovered block when the template lock is %s',
		async ( templateLock ) => {
			await render(
				<Editor content={ inContainer( INVALID_ITEM, templateLock ) } />
			);

			getRecoveryButton().element().focus();
			await userEvent.keyboard( '{Enter}' );

			const item = page.getByRole( 'document', { name: 'Block: Item' } );
			await expect.element( item ).toHaveFocus();
			expect(
				select( blockEditorStore ).getSelectedBlock()
			).toMatchObject( { name: 'test/item', isValid: true } );

			await userEvent.keyboard( 'Oh ' );
			await expect.element( item ).toHaveTextContent( 'Oh Hello' );
		}
	);

	test( 'undoes and redoes the recovery in one step when the template is locked', async () => {
		await render(
			<Editor content={ inContainer( INVALID_ITEM, 'all' ) } />
		);
		const undo = page.getByRole( 'button', { name: 'Undo' } );
		await expect.element( undo ).toBeDisabled();

		await userEvent.click( getRecoveryButton() );
		await userEvent.click( undo );

		await expect.element( undo ).toBeDisabled();
		await expect.element( getRecoveryButton() ).toBeVisible();
		expect( getContent() ).toBe( inContainer( INVALID_ITEM, 'all' ) );

		await userEvent.click( page.getByRole( 'button', { name: 'Redo' } ) );

		await expect
			.poll( getContent )
			.toBe( inContainer( RECOVERED_ITEM, 'all' ) );
	} );
} );
