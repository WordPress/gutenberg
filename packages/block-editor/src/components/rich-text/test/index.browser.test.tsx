import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { useState } from '@wordpress/element';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import BlockEditorProvider from '../../provider';
import BlockList from '../../block-list';
import { useBlockProps } from '../../block-list/use-block-props';
import type { Completer } from '../../autocomplete/types';
import RichText from '../';

const FRUIT = [ 'Apple', 'Orange' ];

const autocompleters = [
	{
		name: 'test/fruit',
		triggerPrefix: '@',
		options: FRUIT,
		getOptionLabel: ( option: string ) => option,
		getOptionKeywords: ( option: string ) => [ option ],
		getOptionCompletion: ( option: string ) => option,
	},
] as Completer[];

function Field( { label }: { label: string } ) {
	const [ value, setValue ] = useState( '' );
	return (
		<>
			<RichText
				aria-label={ label }
				value={ value }
				onChange={ setValue }
				autocompleters={ autocompleters }
			>
				{ () => <span>{ `${ label } is selected` }</span> }
			</RichText>
			<output aria-label={ `${ label } value` }>{ value }</output>
		</>
	);
}

function Editor() {
	const [ blocks, setBlocks ] = useState( () => [
		createBlock( 'test/text' ),
	] );
	return (
		<BlockEditorProvider
			value={ blocks }
			onInput={ setBlocks }
			onChange={ setBlocks }
		>
			<BlockList />
			<Field label="First" />
			<Field label="Second" />
		</BlockEditorProvider>
	);
}

describe( 'RichText outside a block', () => {
	beforeEach( () => {
		registerBlockType< { content: string } >( 'test/text', {
			apiVersion: 3,
			title: 'Text',
			category: 'text',
			attributes: { content: { type: 'string', default: 'Hello' } },
			edit: function Edit( { attributes, setAttributes } ) {
				return (
					<RichText
						{ ...useBlockProps() }
						identifier="content"
						value={ attributes.content }
						onChange={ ( content ) => setAttributes( { content } ) }
					>
						{ () => <span>Block is selected</span> }
					</RichText>
				);
			},
			save: () => null,
		} );
	} );

	afterEach( () => {
		unregisterBlockType( 'test/text' );
	} );

	it( 'opens the autocompleter and inserts the completion', async () => {
		await render( <Editor /> );

		await userEvent.click( page.getByRole( 'textbox', { name: 'First' } ) );
		await userEvent.keyboard( '@ora' );
		await expect
			.element( page.getByRole( 'option', { name: 'Orange' } ) )
			.toBeVisible();
		await userEvent.keyboard( '{Enter}' );

		await expect
			.element( page.getByRole( 'status', { name: 'First value' } ) )
			.toHaveTextContent( /^Orange$/ );
	} );

	it( 'inserts and removes a line break', async () => {
		await render( <Editor /> );
		const value = page.getByRole( 'status', { name: 'First value' } );

		await userEvent.click( page.getByRole( 'textbox', { name: 'First' } ) );
		await userEvent.keyboard( 'one{Enter}two' );
		await expect.element( value ).toHaveTextContent( /^one<br>two$/ );

		await userEvent.keyboard( '{Backspace>4/}' );
		await expect.element( value ).toHaveTextContent( /^one$/ );
	} );

	it( 'selects only the field or block with focus', async () => {
		await render( <Editor /> );
		const status = page.getByText( /is selected$/ );

		for ( const [ field, text ] of [
			[ page.getByText( 'Hello' ), 'Block is selected' ],
			[
				page.getByRole( 'textbox', { name: 'First' } ),
				'First is selected',
			],
			[
				page.getByRole( 'textbox', { name: 'Second' } ),
				'Second is selected',
			],
			[ page.getByText( 'Hello' ), 'Block is selected' ],
		] as const ) {
			await userEvent.click( field );
			// Fails if more than one element matches.
			await expect.element( status ).toHaveTextContent( text );
		}
	} );
} );
