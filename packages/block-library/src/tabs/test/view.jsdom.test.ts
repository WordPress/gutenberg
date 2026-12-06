import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
	getContext,
	getElement,
	store,
	withSyncEvent,
} from '@wordpress/interactivity';

type TabsState = Record< string, unknown > & { tabsList?: string[] };
type TabsStoreConfig = { state: TabsState };

let mockRegisteredStore: TabsStoreConfig | null = null;
let mockCurrentContext: Record< string, unknown > | null = null;

vi.mock( import( '@wordpress/interactivity' ), () => ( {
	store: ( ( _name: string, config: TabsStoreConfig ) => {
		mockRegisteredStore = config;
		return config;
	} ) as unknown as typeof store,
	getContext: ( () => mockCurrentContext ) as typeof getContext,
	getElement: ( () => ( {
		attributes: {},
	} ) ) as unknown as typeof getElement,
	withSyncEvent: ( ( fn: ( ...args: unknown[] ) => unknown ) =>
		fn ) as unknown as typeof withSyncEvent,
} ) );

describe( 'Tabs view script', () => {
	beforeEach( async () => {
		vi.resetModules();
		mockRegisteredStore = null;
		mockCurrentContext = null;
		await import( '../view' );
	} );

	it( 'uses the tab list from the local context', () => {
		mockCurrentContext = {
			tabsId: 'tabs_1',
			tabsList: [ 'tabs_1-tab-1', 'tabs_1-tab-2' ],
		};

		expect( mockRegisteredStore!.state.tabsList ).toEqual( [
			'tabs_1-tab-1',
			'tabs_1-tab-2',
		] );
	} );

	it( 'falls back to global state for markup without a context list', () => {
		mockCurrentContext = { tabsId: 'legacy-tabs' };
		mockRegisteredStore!.state[ 'legacy-tabs' ] = [
			'legacy-tab-1',
			'legacy-tab-2',
			'legacy-tab-3',
		];

		expect( mockRegisteredStore!.state.tabsList ).toEqual( [
			'legacy-tab-1',
			'legacy-tab-2',
			'legacy-tab-3',
		] );
	} );

	it( 'prefers context over a conflicting global state entry', () => {
		const conflictingId = 'tabs_2';
		mockCurrentContext = {
			tabsId: conflictingId,
			tabsList: [ 'fragment-tab-1' ],
		};
		mockRegisteredStore!.state[ conflictingId ] = [ 'stale-page-tab-1' ];

		expect( mockRegisteredStore!.state.tabsList ).toEqual( [
			'fragment-tab-1',
		] );
	} );
} );
