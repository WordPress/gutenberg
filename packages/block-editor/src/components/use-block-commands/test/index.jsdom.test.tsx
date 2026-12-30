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
import type { Block } from '@wordpress/blocks';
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

describe( 'block transform commands group deduplication', () => {
	let registry: ReturnType< typeof createRegistry >;

	function getCommands( loaderName: string ) {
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
			.find( ( config ) => config.name === loaderName );
		if ( ! loader ) {
			throw new Error( `Missing command loader: ${ loaderName }.` );
		}

		const { result } = renderHook( () => loader.hook( { search: '' } ), {
			wrapper,
		} );
		return result.current?.commands ?? [];
	}

	function resetAndSelect( blocks: Block[] ) {
		registry.dispatch( store ).resetBlocks( blocks );
		if ( blocks.length === 1 ) {
			registry.dispatch( store ).selectBlock( blocks[ 0 ].clientId );
		} else {
			registry
				.dispatch( store )
				.multiSelect(
					blocks[ 0 ].clientId,
					blocks[ blocks.length - 1 ].clientId
				);
		}
	}

	const groupBlockNames = [
		'test/group',
		'test/group-no-wildcard',
		'test/plain',
		'test/custom-to-group',
		'test/conditional-to-group',
		'test/specific-from-group',
	];

	beforeAll( () => {
		registerBlockType( 'test/group', {
			apiVersion: 3,
			title: 'Group',
			category: 'design',
			variations: [
				{
					name: 'row',
					title: 'Row',
					scope: [ 'transform' ],
				},
			],
			transforms: {
				from: [
					{
						type: 'block',
						isMultiBlock: true,
						blocks: [ '*' ],
						__experimentalConvert: ( blocks: Block[] ) =>
							createBlock( 'test/group', {}, blocks ),
					},
					{
						type: 'block',
						blocks: [ 'test/specific-from-group' ],
						priority: 1,
						transform: () => createBlock( 'test/group' ),
					},
				],
			},
			save: () => null,
		} );
		registerBlockType( 'test/group-no-wildcard', {
			apiVersion: 3,
			title: 'Group fallback',
			category: 'design',
			transforms: {
				from: [
					{
						type: 'block',
						blocks: [ 'test/plain' ],
						transform: () =>
							createBlock( 'test/group-no-wildcard' ),
					},
				],
			},
			save: () => null,
		} );
		registerBlockType( 'test/plain', {
			apiVersion: 3,
			title: 'Plain',
			category: 'text',
			transforms: {
				to: [
					{
						type: 'block',
						blocks: [ 'test/group' ],
						variationName: 'row',
						transform: () => createBlock( 'test/group' ),
					},
				],
			},
			save: () => null,
		} );
		registerBlockType( 'test/custom-to-group', {
			apiVersion: 3,
			title: 'Custom to group',
			category: 'text',
			transforms: {
				to: [
					{
						type: 'block',
						blocks: [ 'test/group' ],
						transform: () => createBlock( 'test/group' ),
					},
				],
			},
			save: () => null,
		} );
		registerBlockType( 'test/conditional-to-group', {
			apiVersion: 3,
			title: 'Conditional to group',
			category: 'text',
			attributes: { useCustomTransform: { type: 'boolean' } },
			transforms: {
				to: [
					{
						type: 'block',
						blocks: [ 'test/group' ],
						isMatch: ( {
							useCustomTransform,
						}: {
							useCustomTransform?: boolean;
						} ) => !! useCustomTransform,
						transform: () => createBlock( 'test/group' ),
					},
				],
			},
			save: () => null,
		} );
		registerBlockType( 'test/specific-from-group', {
			apiVersion: 3,
			title: 'Specific from group',
			category: 'text',
			save: () => null,
		} );
	} );

	afterAll( () => {
		groupBlockNames.forEach( ( name ) => unregisterBlockType( name ) );
	} );

	beforeEach( () => {
		registry = createRegistry();
		registry.register( store );
		registry.register( blocksStore );
		registry
			.dispatch( blocksStore )
			.addBlockTypes(
				groupBlockNames.map( ( name ) => getBlockType( name )! )
			);
		registry.dispatch( blocksStore ).setGroupingBlockName( 'test/group' );
		vi.mocked( useCommandLoader ).mockClear();
	} );

	it( 'omits Transform to Group when it matches the Group quick action, while keeping variations', () => {
		resetAndSelect( [ createBlock( 'test/plain' ) ] );

		const transformNames = getCommands(
			'core/block-editor/blockTransforms'
		).map( ( command ) => command.name );
		const quickActionNames = getCommands(
			'core/block-editor/blockQuickActions'
		).map( ( command ) => command.name );

		expect( quickActionNames ).toContain(
			'core/block-editor/action-Group'
		);
		expect( transformNames ).not.toContain(
			'core/block-editor/transform-to-test-group'
		);
		expect( transformNames ).toContain(
			'core/block-editor/transform-to-test-group-row'
		);
	} );

	it( 'omits Transform to Group for a multi-block selection using the wildcard transform', () => {
		resetAndSelect( [
			createBlock( 'test/plain' ),
			createBlock( 'test/plain' ),
		] );

		const transformNames = getCommands(
			'core/block-editor/blockTransforms'
		).map( ( command ) => command.name );

		expect( transformNames ).not.toContain(
			'core/block-editor/transform-to-test-group'
		);
	} );

	it( 'keeps Transform to Group when the block defines a matching to transform', () => {
		resetAndSelect( [ createBlock( 'test/custom-to-group' ) ] );

		const transformNames = getCommands(
			'core/block-editor/blockTransforms'
		).map( ( command ) => command.name );

		expect( transformNames ).toContain(
			'core/block-editor/transform-to-test-group'
		);
	} );

	it( 'keeps Transform to Group when a conditional to transform matches', () => {
		resetAndSelect( [
			createBlock( 'test/conditional-to-group', {
				useCustomTransform: true,
			} ),
		] );

		expect(
			getCommands( 'core/block-editor/blockTransforms' ).map(
				( command ) => command.name
			)
		).toContain( 'core/block-editor/transform-to-test-group' );
	} );

	it( 'omits Transform to Group when a conditional to transform does not match', () => {
		resetAndSelect( [
			createBlock( 'test/conditional-to-group', {
				useCustomTransform: false,
			} ),
		] );

		expect(
			getCommands( 'core/block-editor/blockTransforms' ).map(
				( command ) => command.name
			)
		).not.toContain( 'core/block-editor/transform-to-test-group' );
	} );

	it( 'keeps Transform to Group when a higher-priority from transform overrides the wildcard', () => {
		resetAndSelect( [ createBlock( 'test/specific-from-group' ) ] );

		const transformNames = getCommands(
			'core/block-editor/blockTransforms'
		).map( ( command ) => command.name );

		expect( transformNames ).toContain(
			'core/block-editor/transform-to-test-group'
		);
	} );

	it( 'omits Transform to Group when the grouping block has no wildcard convert transform', () => {
		registry
			.dispatch( blocksStore )
			.setGroupingBlockName( 'test/group-no-wildcard' );
		resetAndSelect( [ createBlock( 'test/plain' ) ] );

		const transformNames = getCommands(
			'core/block-editor/blockTransforms'
		).map( ( command ) => command.name );

		expect( transformNames ).not.toContain(
			'core/block-editor/transform-to-test-group-no-wildcard'
		);
	} );
} );
