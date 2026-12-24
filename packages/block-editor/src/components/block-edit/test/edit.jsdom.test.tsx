import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
	registerBlockType,
	unregisterBlockType,
	getBlockTypes,
} from '@wordpress/blocks';
import Edit from '../edit';
import { BlockContextProvider } from '../../block-context';
import { PrivateBlockContext } from '../../block-list/private-block-context';

const noop = () => null;

describe( 'Edit', () => {
	afterEach( () => {
		getBlockTypes().forEach( ( block ) => {
			unregisterBlockType( block.name );
		} );
	} );

	it( 'should return null if block type not defined', () => {
		const { container } = render( <Edit name="core/test-block" /> );

		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'should use edit implementation of block', () => {
		const edit = () => <div data-testid="foo-bar" />;

		registerBlockType( 'core/test-block', {
			attributes: {},
			apiVersion: 3,
			save: noop,
			category: 'text',
			title: 'block title',
			edit,
		} );

		render( <Edit name="core/test-block" /> );

		expect( screen.getByTestId( 'foo-bar' ) ).toBeVisible();
	} );

	it( 'should use save implementation of block as fallback', () => {
		const save = () => <div data-testid="foo-bar" />;

		registerBlockType( 'core/test-block', {
			attributes: {},
			apiVersion: 3,
			save,
			category: 'text',
			title: 'block title',
		} );

		render( <Edit name="core/test-block" /> );

		expect( screen.getByTestId( 'foo-bar' ) ).toBeVisible();
	} );

	it( 'should combine the default class name with a custom one', () => {
		const edit = ( { className }: { className?: string } ) => (
			<div data-testid="foo-bar" className={ className } />
		);
		const attributes = {
			className: 'my-class',
		};

		registerBlockType( 'core/test-block', {
			attributes: {},
			edit,
			save: noop,
			category: 'text',
			title: 'block title',
		} );

		render( <Edit name="core/test-block" attributes={ attributes } /> );

		// This test is for API version 1 blocks, so the console warning is intentional.
		// API version 1 blocks automatically receive the default block class name,
		// while API version 2+ blocks require useBlockProps() to be used explicitly.
		expect( console ).toHaveWarnedWith(
			'Block with API version 2 or lower is deprecated since version 6.9. See: https://developer.wordpress.org/block-editor/reference-guides/block-api/block-api-versions/block-migration-for-iframe-editor-compatibility/ Note: The block "core/test-block" is registered with API version 1. This means that the post editor may work as a non-iframe editor. Since all editors are planned to work as iframes in the future, set the `apiVersion` field to 3 and test the block inside the iframe editor.'
		);

		const editElement = screen.getByTestId( 'foo-bar' );
		expect( editElement ).toHaveClass( 'wp-block-test-block' );
		expect( editElement ).toHaveClass( 'my-class' );
	} );

	it( 'should assign context', () => {
		// The test context holds a string.
		const edit = ( { context }: { context: Record< string, unknown > } ) =>
			context.value as string;
		registerBlockType( 'core/test-block', {
			attributes: {},
			apiVersion: 3,
			category: 'text',
			title: 'block title',
			usesContext: [ 'value' ],
			edit,
			save: noop,
		} );

		const { container } = render(
			<BlockContextProvider value={ { value: 'Ok' } }>
				<Edit name="core/test-block" />
			</BlockContextProvider>
		);

		expect( container ).toHaveTextContent( 'Ok' );
	} );

	it.each( [ 'url', 'mediaUrl' ] )(
		'should discard a bound %s value that is not a URL',
		( attributeName ) => {
			const edit = ( {
				attributes,
			}: {
				attributes: Record< string, unknown >;
			} ) => String( attributes[ attributeName ] );
			registerBlockType( 'core/test-block', {
				attributes: { [ attributeName ]: { type: 'string' } },
				apiVersion: 3,
				category: 'text',
				title: 'block title',
				edit,
				save: noop,
			} );

			const { container } = render(
				<PrivateBlockContext.Provider
					value={ {
						bindableAttributes: [ attributeName ],
						blockBindingsSources: {
							'test/source': {
								label: 'Test source',
								getValues: () => ( {
									[ attributeName ]: 'Field label',
								} ),
							},
						},
					} }
				>
					<Edit
						name="core/test-block"
						attributes={ {
							metadata: {
								bindings: {
									[ attributeName ]: {
										source: 'test/source',
									},
								},
							},
						} }
					/>
				</PrivateBlockContext.Provider>
			);

			expect( container ).toHaveTextContent( 'null' );
		}
	);

	describe( 'light wrapper', () => {
		it( 'should assign context', () => {
			// The test context holds a string.
			const edit = ( {
				context,
			}: {
				context: Record< string, unknown >;
			} ) => context.value as string;
			registerBlockType( 'core/test-block', {
				attributes: {},
				apiVersion: 3,
				category: 'text',
				title: 'block title',
				usesContext: [ 'value' ],
				edit,
				save: noop,
			} );

			const { container } = render(
				<BlockContextProvider value={ { value: 'Ok' } }>
					<Edit name="core/test-block" />
				</BlockContextProvider>
			);

			expect( container ).toHaveTextContent( 'Ok' );
		} );
	} );
} );
