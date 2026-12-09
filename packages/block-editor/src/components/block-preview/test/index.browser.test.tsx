import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { screen, waitFor, within } from '@testing-library/react';
import {
	registerBlockType,
	unregisterBlockType,
	createBlock,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import '../../../hooks';
import BlockPreview from '../';
import { ExperimentalBlockEditorProvider } from '../../provider';
import { useBlockProps } from '../../block-list/use-block-props';

describe( 'BlockPreview', () => {
	beforeAll( () => {
		registerBlockType( 'core/test-align-block', {
			apiVersion: 3,
			category: 'text',
			title: 'Test align block',
			supports: {
				align: [ 'wide', 'full' ],
			},
			save: () => <div { ...useBlockProps.save() }>Test align block</div>,
			edit: function Edit() {
				return <div { ...useBlockProps() }>Test align block</div>;
			},
		} as unknown as BlockConfiguration );
	} );

	afterAll( () => {
		unregisterBlockType( 'core/test-align-block' );
	} );

	it( 'preserves theme-supported alignment classes on root blocks in previews', async () => {
		const blocks = [
			createBlock( 'core/test-align-block', { align: 'full' } ),
		];

		await render(
			<div style={ { width: 800 } }>
				<ExperimentalBlockEditorProvider
					value={ [] }
					settings={ {
						supportsLayout: true,
						__experimentalFeatures: {
							layout: {
								contentSize: '645px',
								wideSize: '1340px',
							},
						},
					} }
				>
					<BlockPreview blocks={ blocks } viewportWidth={ 800 } />
				</ExperimentalBlockEditorProvider>
			</div>
		);

		await waitFor( () => {
			const iframe =
				screen.getByTitle< HTMLIFrameElement >( 'Editor canvas' );
			const body = iframe.contentDocument?.body;
			expect( body ).toBeDefined();
			expect(
				within( body! ).getByText( 'Test align block' )
			).toHaveClass( 'alignfull' );
		} );
	} );

	it( 'omits wide alignment class when theme layout does not define wideSize', async () => {
		const blocks = [
			createBlock( 'core/test-align-block', { align: 'wide' } ),
		];

		await render(
			<div style={ { width: 800 } }>
				<ExperimentalBlockEditorProvider
					value={ [] }
					settings={ {
						supportsLayout: true,
						__experimentalFeatures: {
							layout: {
								contentSize: '645px',
							},
						},
					} }
				>
					<BlockPreview blocks={ blocks } viewportWidth={ 800 } />
				</ExperimentalBlockEditorProvider>
			</div>
		);

		await waitFor( () => {
			const iframe =
				screen.getByTitle< HTMLIFrameElement >( 'Editor canvas' );
			const body = iframe.contentDocument?.body;
			expect( body ).toBeDefined();
			expect(
				within( body! ).getByText( 'Test align block' )
			).not.toHaveClass( 'alignwide' );
		} );
	} );
} );
