import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import { unlock } from '../lock-unlock';
import TemplateEdit from '../post_type_supports/template/edit';

const field = {
	id: 'template',
	getValue: ( { item }: { item: { template?: string } } ) => item.template,
	// The default `setValue` DataForm gives a field without its own.
	setValue: ( { value }: { value: string } ) => ( { template: value } ),
} as any;

const CUSTOM_TEMPLATES = [ { slug: 'custom', title: { rendered: 'Custom' } } ];
const DEFAULT_TEMPLATE = {
	slug: 'single',
	title: { rendered: 'Single Posts' },
};

// The field reads the post type, the theme, and the templates from the
// `core` store; a stand-in avoids the resolvers' requests.
function createTestRegistry( { isBlockTheme }: { isBlockTheme: boolean } ) {
	const store = createReduxStore( 'core', {
		reducer: ( state = {} ) => state,
		selectors: {
			getPostType: () => ( { viewable: true } ),
			getCurrentTheme: () => ( { is_block_theme: isBlockTheme } ),
			getEntityRecords: () => CUSTOM_TEMPLATES,
			getDefaultTemplateId: () => 'theme//single',
			getEntityRecord: () => DEFAULT_TEMPLATE,
		},
	} );
	unlock( store ).registerPrivateSelectors( {
		getTemplateId: () => 'theme//single',
		getHomePage: () => null,
		getPostsPageId: () => null,
	} );
	const registry = createRegistry();
	registry.register( store );
	return registry;
}

// The select opens and picks on pointer events, as a user's click fires them.
function click( element: HTMLElement ) {
	fireEvent.pointerDown( element, { pointerType: 'mouse' } );
	fireEvent.mouseDown( element );
	fireEvent.pointerUp( element, { pointerType: 'mouse' } );
	fireEvent.mouseUp( element );
	fireEvent.click( element );
}

describe( 'TemplateEdit', () => {
	it( 'shows the default template of a block theme as the selected one', () => {
		render(
			<RegistryProvider
				value={ createTestRegistry( { isBlockTheme: true } ) }
			>
				<TemplateEdit
					data={ {
						id: 1,
						type: 'post',
						slug: 'hello',
						template: '',
					} }
					field={ field }
					onChange={ () => {} }
				/>
			</RegistryProvider>
		);

		const select = screen.getByRole( 'combobox', { name: 'Template' } );
		expect( select ).toHaveTextContent( 'Single Posts' );
		expect( select ).not.toHaveAttribute( 'data-placeholder' );
	} );

	it( 'shows the default template of a classic theme as the selected one', () => {
		render(
			<RegistryProvider
				value={ createTestRegistry( { isBlockTheme: false } ) }
			>
				<TemplateEdit
					data={ {
						id: 1,
						type: 'post',
						template: '',
						available_templates: {
							'': 'Default template',
							'full-width.php': 'Full Width',
						},
					} }
					field={ field }
					onChange={ () => {} }
				/>
			</RegistryProvider>
		);

		const select = screen.getByRole( 'combobox', { name: 'Template' } );
		expect( select ).toHaveTextContent( 'Default template' );
		expect( select ).not.toHaveAttribute( 'data-placeholder' );
	} );

	it( 'lists the templates added with the theme_templates filters in a block theme', async () => {
		render(
			<RegistryProvider
				value={ createTestRegistry( { isBlockTheme: true } ) }
			>
				<TemplateEdit
					data={ {
						id: 1,
						type: 'post',
						slug: 'hello',
						template: 'filtered',
						available_templates: {
							'': 'Default template',
							custom: 'Custom',
							filtered: 'Filtered',
						},
					} }
					field={ field }
					onChange={ () => {} }
				/>
			</RegistryProvider>
		);

		const select = screen.getByRole( 'combobox', { name: 'Template' } );
		expect( select ).toHaveTextContent( 'Filtered' );

		click( select );
		const options = await screen.findAllByRole( 'option' );
		// The default template and the block templates are listed once.
		expect( options.map( ( option ) => option.textContent ) ).toEqual( [
			'Single Posts',
			'Custom',
			'Filtered',
		] );
	} );

	it( "passes the edits of the field's setValue to onChange", async () => {
		const setValue = vi.fn( field.setValue );
		const onChange = vi.fn();
		const data = { id: 1, type: 'post', slug: 'hello', template: '' };
		render(
			<RegistryProvider
				value={ createTestRegistry( { isBlockTheme: true } ) }
			>
				<TemplateEdit
					data={ data }
					field={ { ...field, setValue } }
					onChange={ onChange }
				/>
			</RegistryProvider>
		);

		click( screen.getByRole( 'combobox', { name: 'Template' } ) );
		click( await screen.findByRole( 'option', { name: 'Custom' } ) );
		await waitFor( () =>
			expect( screen.queryByRole( 'listbox' ) ).not.toBeInTheDocument()
		);

		expect( setValue ).toHaveBeenCalledWith( {
			item: data,
			value: 'custom',
		} );
		expect( onChange ).toHaveBeenCalledTimes( 1 );
		// The very object `setValue` returned, so a wrapped `setValue` sees
		// what the form gets.
		expect( onChange.mock.calls[ 0 ][ 0 ] ).toBe(
			setValue.mock.results[ 0 ].value
		);
	} );
} );
