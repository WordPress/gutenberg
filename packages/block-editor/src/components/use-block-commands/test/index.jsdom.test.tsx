import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { renderHook } from '@testing-library/react';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import {
	createBlock,
	getBlockType,
	registerBlockType,
	store as blocksStore,
	unregisterBlockType,
} from '@wordpress/blocks';
import { useCommandLoader } from '@wordpress/commands';
import type { PropsWithChildren } from 'react';
import { store } from '../../../store';
import { useBlockCommands } from '..';

vi.mock( import( '@wordpress/commands' ), () => ( {
	useCommandLoader: vi.fn(),
} ) );

describe( 'block quick action visibility command', () => {
	let registry: ReturnType< typeof createRegistry >;
	let clientId: string;

	beforeAll( () =>
		registerBlockType( 'test/visibility-command-lock', {
			apiVersion: 3,
			title: 'Visibility command lock test',
			category: 'text',
			attributes: { lock: { type: 'object' } },
			save: () => null,
		} )
	);

	afterAll( () => unregisterBlockType( 'test/visibility-command-lock' ) );

	beforeEach( () => {
		registry = createRegistry();
		registry.register( store );
		registry.register( blocksStore );
		registry
			.dispatch( blocksStore )
			.addBlockTypes( getBlockType( 'test/visibility-command-lock' )! );
		const block = createBlock( 'test/visibility-command-lock', {
			lock: { edit: true },
		} );
		clientId = block.clientId;
		registry.dispatch( store ).resetBlocks( [ block ] );
		registry.dispatch( store ).selectBlock( clientId );
		vi.mocked( useCommandLoader ).mockClear();
	} );

	it( 'withholds the visibility command from a selection containing an edit-locked block', () => {
		const wrapper = ( { children }: PropsWithChildren ) => (
			<RegistryProvider value={ registry }>{ children }</RegistryProvider>
		);
		renderHook( () => useBlockCommands(), { wrapper } );

		const calls = vi.mocked( useCommandLoader ).mock.calls as [
			{
				name: string;
				hook: ( options: {
					search: string;
				} ) => { commands?: { name: string }[] } | undefined;
			},
		][];
		const loader = calls
			.map( ( [ config ] ) => config )
			.find(
				( config ) =>
					config.name === 'core/block-editor/blockQuickActions'
			);
		if ( ! loader ) {
			throw new Error( 'Missing block quick actions command loader.' );
		}

		const { result } = renderHook( () => loader.hook( { search: '' } ), {
			wrapper,
		} );
		if ( ! result.current?.commands ) {
			throw new Error(
				'Expected the command loader to return commands.'
			);
		}
		expect(
			result.current.commands.map( ( command ) => command.name )
		).not.toContain( 'core/block-editor/action-toggle-visibility' );
	} );
} );
