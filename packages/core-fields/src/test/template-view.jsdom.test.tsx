import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import { unlock } from '../lock-unlock';
import TemplateView from '../post_type_supports/template/view';

const field = {
	id: 'template',
	getValue: ( { item }: { item: { template?: string } } ) => item.template,
} as any;

// The field reads the post type, the theme, and the templates from the
// `core` store; a stand-in avoids the resolvers' requests.
function createTestRegistry() {
	const store = createReduxStore( 'core', {
		reducer: ( state = {} ) => state,
		selectors: {
			getPostType: () => ( { viewable: true } ),
			getCurrentTheme: () => ( { is_block_theme: true } ),
			getEntityRecords: () => [
				{ slug: 'custom', title: { rendered: 'Custom' } },
			],
			getDefaultTemplateId: () => 'theme//single',
			getEntityRecord: () => ( {
				slug: 'single',
				title: { rendered: 'Single Posts' },
			} ),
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

function renderView( item: Record< string, unknown > ) {
	const { container } = render(
		<RegistryProvider value={ createTestRegistry() }>
			<TemplateView
				item={ { id: 1, type: 'post', slug: 'hello', ...item } as any }
				field={ field }
			/>
		</RegistryProvider>
	);
	return container;
}

describe( 'TemplateView', () => {
	it( 'shows the block template assigned in a block theme', () => {
		expect(
			renderView( {
				template: 'custom',
				available_templates: { custom: 'Custom (filtered)' },
			} )
		).toHaveTextContent( /^Custom$/ );
	} );

	it( 'shows a template added with the theme_templates filters in a block theme', () => {
		expect(
			renderView( {
				template: 'filtered',
				available_templates: { filtered: 'Filtered' },
			} )
		).toHaveTextContent( /^Filtered$/ );
	} );

	it( 'shows the default template when the assigned one is not available', () => {
		renderView( { template: 'missing', available_templates: {} } );
		expect( screen.getByText( 'Single Posts' ) ).toBeInTheDocument();
	} );
} );
