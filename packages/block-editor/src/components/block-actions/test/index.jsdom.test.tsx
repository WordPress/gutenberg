import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import {
	createBlock,
	getBlockType,
	getDefaultBlockName,
	setDefaultBlockName,
	registerBlockType,
	store as blocksStore,
	unregisterBlockType,
} from '@wordpress/blocks';
import { store as noticesStore } from '@wordpress/notices';
import { store } from '../../../store';
import BlockActions from '..';

describe( 'default block insertion actions', () => {
	let registry: ReturnType< typeof createRegistry >;
	let previousDefaultBlockName: ReturnType< typeof getDefaultBlockName >;
	const names = [
		'core/paragraph',
		'test/insertion-parent',
		'test/configured-default',
	];
	beforeAll( () => {
		previousDefaultBlockName = getDefaultBlockName();
		setDefaultBlockName( 'core/paragraph' );
		for ( const name of names ) {
			registerBlockType( name, {
				apiVersion: 3,
				title: name,
				category: 'text',
				attributes: {},
				save: () => null,
			} );
		}
	} );
	afterAll( () => {
		setDefaultBlockName( previousDefaultBlockName! );
		for ( const name of names ) {
			unregisterBlockType( name );
		}
	} );
	beforeEach( () => {
		registry = createRegistry();
		registry.register( blocksStore );
		registry.register( store );
		registry.register( noticesStore );
		registry
			.dispatch( blocksStore )
			.setDefaultBlockName( 'core/paragraph' );
		registry
			.dispatch( blocksStore )
			.addBlockTypes( names.map( ( name ) => getBlockType( name )! ) );
	} );

	describe.each( [
		{
			description:
				'an allowed default beside a disallowed selected block',
			atRoot: false,
			allowedBlocks: [ 'test/configured-default' ],
			directInsert: false,
			expectedName: 'test/configured-default',
		},
		{
			description: 'the parent configured default',
			atRoot: false,
			allowedBlocks: [ 'test/configured-default' ],
			selectedName: 'test/configured-default',
			directInsert: false,
			expectedName: 'test/configured-default',
		},
		{
			description: 'the parent configured default with direct insertion',
			atRoot: false,
			allowedBlocks: [ 'core/paragraph', 'test/configured-default' ],
			directInsert: true,
			expectedName: 'test/configured-default',
		},
		{
			description: 'the shared default at the document root',
			atRoot: true,
			allowedBlocks: [ 'core/paragraph' ],
			directInsert: false,
			expectedName: 'core/paragraph',
		},
		{
			description: 'a disallowed configured default',
			atRoot: false,
			allowedBlocks: [ 'core/paragraph' ],
			directInsert: true,
			expectedName: null,
		},
	] )( '$description', ( scenario ) => {
		it.each( [ 'before', 'after' ] )(
			'matches Add %s availability to the block it inserts',
			( position ) => {
				const selectedName = scenario.selectedName ?? 'core/paragraph';
				const block = createBlock( selectedName );
				const parent = createBlock( 'test/insertion-parent', {}, [
					block,
				] );
				const rootClientId = scenario.atRoot ? '' : parent.clientId;
				registry
					.dispatch( store )
					.resetBlocks( scenario.atRoot ? [ block ] : [ parent ] );
				registry
					.dispatch( store )
					.updateBlockListSettings( rootClientId, {
						allowedBlocks: scenario.allowedBlocks,
						defaultBlock: { name: 'test/configured-default' },
						directInsert: scenario.directInsert,
					} );
				render(
					<RegistryProvider value={ registry }>
						<BlockActions clientIds={ [ block.clientId ] }>
							{ ( {
								canInsertBlock,
								onInsertBefore,
								onInsertAfter,
							} ) =>
								canInsertBlock && (
									<button
										onClick={
											position === 'before'
												? onInsertBefore
												: onInsertAfter
										}
									>
										{ `Add ${ position }` }
									</button>
								)
							}
						</BlockActions>
					</RegistryProvider>
				);
				const button = screen.queryByRole( 'button', {
					name: `Add ${ position }`,
				} );
				expect( !! button ).toBe( scenario.expectedName !== null );
				if ( button ) {
					fireEvent.click( button );
				}
				const ids = registry
					.select( store )
					.getBlockOrder( rootClientId );
				let expectedNames = [ selectedName ];
				if ( scenario.expectedName !== null ) {
					expectedNames =
						position === 'before'
							? [ scenario.expectedName, selectedName ]
							: [ selectedName, scenario.expectedName ];
				}
				expect(
					ids.map( ( id ) =>
						registry.select( store ).getBlockName( id )
					)
				).toEqual( expectedNames );
				const originalIndex =
					scenario.expectedName !== null && position === 'before'
						? 1
						: 0;
				expect( ids[ originalIndex ] ).toBe( block.clientId );
			}
		);
	} );
} );
