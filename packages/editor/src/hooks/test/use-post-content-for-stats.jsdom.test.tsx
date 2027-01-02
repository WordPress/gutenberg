import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { store as blockEditorStore } from '@wordpress/block-editor';
import {
	createBlock,
	registerBlockType,
	serialize,
	unregisterBlockType,
	type Block,
} from '@wordpress/blocks';
import { store as coreStore } from '@wordpress/core-data';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import CharacterCount from '../../components/character-count';
import TimeToRead from '../../components/time-to-read';
import WordCount from '../../components/word-count';
import { store as editorStore } from '../../store';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

describe( 'Post statistics', () => {
	beforeAll( () => {
		registerBlockType( 'core/block', {
			apiVersion: 3,
			title: 'Synced pattern',
			attributes: { ref: { type: 'number' } },
			save: () => null,
		} );
		registerBlockType( 'core/post-content', {
			apiVersion: 3,
			title: 'Post Content',
			save: () => null,
		} );
		registerBlockType< { content: string } >( 'core/paragraph', {
			apiVersion: 3,
			title: 'Paragraph',
			attributes: { content: { type: 'string', source: 'html' } },
			save: ( { attributes } ) => <p>{ attributes.content }</p>,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'core/block' );
		unregisterBlockType( 'core/post-content' );
		unregisterBlockType( 'core/paragraph' );
	} );

	function renderStats( blocks: Block[], templatePattern?: Block ) {
		const registry = createRegistry();
		registry.register( blockEditorStore );
		registry.register( coreStore );
		registry.register( editorStore );
		const core = registry.dispatch( coreStore );
		core.addEntities( [
			{ kind: 'postType', name: 'post', baseURL: '/wp/v2/posts' },
		] );
		core.receiveEntityRecords( 'postType', 'post', [
			{ id: 1, content: serialize( blocks ) },
		] );
		core.finishResolution( 'getEntityRecord', [ 'postType', 'post', 1 ] );
		registry.dispatch( editorStore ).setEditedPost( 'post', 1 );
		const editor = registry.dispatch( blockEditorStore );
		if ( templatePattern ) {
			registry
				.dispatch( editorStore )
				.setRenderingMode( 'template-locked' );
			const postContent = createBlock( 'core/post-content' );
			editor.resetBlocks( [ templatePattern, postContent ] );
			editor.setHasControlledInnerBlocks( postContent.clientId, true );
			editor.replaceInnerBlocks( postContent.clientId, blocks );
		} else {
			editor.resetBlocks( blocks );
		}

		render(
			<RegistryProvider value={ registry }>
				<div>
					Words: <WordCount />
				</div>
				<div>
					Characters: <CharacterCount />
				</div>
				<TimeToRead />
			</RegistryProvider>
		);

		return {
			getContent: registry.select( editorStore ).getEditedPostContent,
			loadPattern( pattern: Block, children: Block[] ) {
				act( () => {
					editor.setHasControlledInnerBlocks(
						pattern.clientId,
						true
					);
					editor.replaceInnerBlocks( pattern.clientId, children );
				} );
			},
		};
	}

	function paragraph( content: string ) {
		return createBlock( 'core/paragraph', { content } );
	}

	it( 'counts ordinary post content', () => {
		renderStats( [ paragraph( 'One two' ) ] );
		expect( screen.getByText( 'Words:' ) ).toHaveTextContent( 'Words: 2' );
		expect( screen.getByText( 'Characters: 7' ) ).toBeInTheDocument();
	} );

	it( 'counts a pattern when it loads without changing the saved post', () => {
		const pattern = createBlock( 'core/block', { ref: 2 } );
		const { getContent, loadPattern } = renderStats( [
			paragraph( 'One' ),
			pattern,
		] );
		const content = getContent();
		loadPattern( pattern, [ paragraph( 'Two three' ) ] );
		expect( screen.getByText( 'Words:' ) ).toHaveTextContent( 'Words: 3' );
		expect( screen.getByText( 'Characters: 12' ) ).toBeInTheDocument();
		expect( getContent() ).toBe( content );
	} );

	it( 'counts each occurrence of a nested pattern once', () => {
		const first = createBlock( 'core/block', { ref: 2 } );
		const outer = createBlock( 'core/block', { ref: 3 } );
		const nested = createBlock( 'core/block', { ref: 2 } );
		const { loadPattern } = renderStats( [ first, outer ] );
		loadPattern( first, [ paragraph( 'One two' ) ] );
		loadPattern( outer, [ paragraph( 'Three' ), nested ] );
		loadPattern( nested, [ paragraph( 'One two' ) ] );
		expect( screen.getByText( 'Words:' ) ).toHaveTextContent( 'Words: 5' );
		expect( screen.getByText( 'Characters: 19' ) ).toBeInTheDocument();
	} );

	it( 'keeps counting the post when a pattern is unavailable', () => {
		renderStats( [
			paragraph( 'One' ),
			createBlock( 'core/block', { ref: 2 } ),
		] );
		expect( screen.getByText( 'Words:' ) ).toHaveTextContent( 'Words: 1' );
		expect( screen.getByText( 'Characters: 3' ) ).toBeInTheDocument();
	} );

	it( 'counts patterns in the post and excludes patterns in its template', () => {
		const postPattern = createBlock( 'core/block', { ref: 2 } );
		const templatePattern = createBlock( 'core/block', { ref: 3 } );
		const { loadPattern } = renderStats( [ postPattern ], templatePattern );
		loadPattern( templatePattern, [ paragraph( 'Site header' ) ] );
		loadPattern( postPattern, [ paragraph( 'One' ) ] );
		expect( screen.getByText( 'Words:' ) ).toHaveTextContent( 'Words: 1' );
		expect( screen.getByText( 'Characters: 3' ) ).toBeInTheDocument();
	} );

	it( 'includes synced patterns in the reading time', () => {
		const pattern = createBlock( 'core/block', { ref: 2 } );
		const { loadPattern } = renderStats( [ pattern ] );
		loadPattern( pattern, [ paragraph( 'Word '.repeat( 378 ) ) ] );
		expect( screen.getByText( 'minutes' ) ).toHaveTextContent(
			'2 minutes'
		);
	} );
} );
