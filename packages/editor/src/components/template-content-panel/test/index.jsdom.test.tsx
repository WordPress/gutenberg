import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
	createBlock,
	getBlockType,
	registerBlockType,
	store as blocksStore,
	unregisterBlockType,
} from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as interfaceStore } from '@wordpress/interface';
import { store as editorStore } from '../../../store';
import TemplateContentPanel from '../';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

describe( 'TemplateContentPanel', () => {
	beforeAll( () => {
		registerBlockType( 'core/post-title', {
			apiVersion: 3,
			title: 'Title',
			category: 'theme',
			save: () => null,
		} );
		registerBlockType( 'core/template-part', {
			apiVersion: 3,
			title: 'Template Part',
			category: 'theme',
			save: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'core/post-title' );
		unregisterBlockType( 'core/template-part' );
	} );

	function setup(
		postType: string,
		renderingMode: 'post-only' | 'template-locked' = 'template-locked'
	) {
		const registry = createRegistry();
		for ( const store of [
			blocksStore,
			blockEditorStore,
			editorStore,
			interfaceStore,
		] ) {
			registry.register( store );
		}
		for ( const name of [ 'core/post-title', 'core/template-part' ] ) {
			registry
				.dispatch( blocksStore )
				.addBlockTypes( getBlockType( name )! );
		}
		registry.dispatch( editorStore ).setEditedPost( postType, 'test' );
		registry.dispatch( editorStore ).setRenderingMode( renderingMode );
		registry
			.dispatch( blockEditorStore )
			.resetBlocks( [
				createBlock( 'core/post-title' ),
				createBlock( 'core/template-part' ),
			] );
		render(
			<RegistryProvider value={ registry }>
				<TemplateContentPanel />
			</RegistryProvider>
		);
	}

	it.each( [ 'post', 'page' ] )(
		'hides the Content panel when the template is shown for a %s',
		( postType ) => {
			setup( postType );
			expect(
				screen.queryByRole( 'button', { name: /^Content$/ } )
			).not.toBeInTheDocument();
		}
	);

	it.each( [ 'post-only', 'template-locked' ] as const )(
		'shows template parts when editing a template in %s mode',
		( renderingMode ) => {
			setup( 'wp_template', renderingMode );
			expect(
				screen.getByRole( 'button', { name: /^Content$/ } )
			).toBeVisible();
			expect(
				screen.getByRole( 'button', { name: /^Template Part$/ } )
			).toBeVisible();
		}
	);
} );
