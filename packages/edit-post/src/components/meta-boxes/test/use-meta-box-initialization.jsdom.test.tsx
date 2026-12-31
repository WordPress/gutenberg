import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RegistryProvider, createRegistry } from '@wordpress/data';
import { useMetaBoxInitialization } from '../use-meta-box-initialization';
import { STORE_NAME } from '../../../store/constants';
import type { MetaBox } from '../../../store/types';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

// Mock unlock to be an identity function so private actions are directly accessible.
vi.mock( import( '../../../lock-unlock' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	unlock: < T, >( value: unknown ) => value as T,
} ) );

const storeConfig = {
	actions: {
		forceUpdate: vi.fn( () => ( { type: 'FORCE_UPDATE' } ) ),
	},
	reducer: ( state = {}, action: { type: string } ) =>
		action.type === 'FORCE_UPDATE' ? { ...state } : state,
};

const setCollaborationSupported = vi.fn( () => ( {
	type: 'SET_COLLABORATION_SUPPORTED',
} ) );

const initializeMetaBoxes = vi.fn( () => ( {
	type: 'META_BOXES_INITIALIZED',
} ) );

const updateEditorSettings = vi.fn( () => ( {
	type: 'UPDATE_EDITOR_SETTINGS',
} ) );

function createMockStores( {
	isEditorReady = true,
	isCollaborationEnabled = true,
	metaBoxes = [],
}: {
	isEditorReady?: boolean;
	isCollaborationEnabled?: boolean;
	metaBoxes?: MetaBox[];
} = {} ) {
	return {
		'core/editor': {
			...storeConfig,
			actions: {
				...storeConfig.actions,
				updateEditorSettings,
			},
			selectors: {
				__unstableIsEditorReady: vi.fn( () => isEditorReady ),
				isCollaborationEnabledForCurrentPost: vi.fn(
					() => isCollaborationEnabled
				),
			},
		},
		core: {
			...storeConfig,
			actions: {
				...storeConfig.actions,
				setCollaborationSupported,
			},
		},
		[ STORE_NAME ]: {
			...storeConfig,
			actions: {
				...storeConfig.actions,
				initializeMetaBoxes,
			},
			selectors: {
				getAllMetaBoxes: vi.fn( () => metaBoxes ),
				hasMetaBoxes: vi.fn( () => metaBoxes.length > 0 ),
				getActiveMetaBoxLocations: vi.fn( () =>
					metaBoxes.length > 0 ? [ 'normal' ] : []
				),
			},
		},
	};
}

function TestComponent( { enabled }: { enabled: boolean } ) {
	useMetaBoxInitialization( enabled );
	return null;
}

function renderHook(
	registry: ReturnType< typeof createRegistry >,
	enabled = true
) {
	return render(
		<RegistryProvider value={ registry }>
			<TestComponent enabled={ enabled } />
		</RegistryProvider>
	);
}

describe( 'useMetaBoxInitialization', () => {
	afterEach( () => {
		setCollaborationSupported.mockClear();
		initializeMetaBoxes.mockClear();
		updateEditorSettings.mockClear();
	} );

	it( 'disables collaboration when metaboxes are present', () => {
		const mockStores = createMockStores( {
			metaBoxes: [
				{ id: 'my-metabox', title: 'My Meta Box' },
				{ id: 'another-metabox', title: 'Another' },
			],
		} );
		const registry = createRegistry( mockStores );

		renderHook( registry );

		expect( initializeMetaBoxes ).toHaveBeenCalled();
		expect( setCollaborationSupported ).toHaveBeenCalledWith( false );
	} );

	it( 'does not disable collaboration when all metaboxes are rtcCompatible', () => {
		const mockStores = createMockStores( {
			metaBoxes: [
				{
					id: 'my-metabox',
					title: 'My Meta Box',
					__rtc_compatible: true,
				},
				{
					id: 'another-metabox',
					title: 'Another',
					__rtc_compatible: true,
				},
			],
		} );
		const registry = createRegistry( mockStores );

		renderHook( registry );

		expect( initializeMetaBoxes ).toHaveBeenCalled();
		expect( setCollaborationSupported ).not.toHaveBeenCalled();
	} );

	it( 'disables collaboration when some metaboxes lack rtcCompatible', () => {
		const mockStores = createMockStores( {
			metaBoxes: [
				{
					id: 'compatible-metabox',
					title: 'Compatible',
					__rtc_compatible: true,
				},
				{ id: 'incompatible-metabox', title: 'Incompatible' },
			],
		} );
		const registry = createRegistry( mockStores );

		renderHook( registry );

		expect( setCollaborationSupported ).toHaveBeenCalledWith( false );
	} );

	it( 'does not disable collaboration when the only metabox is rtcCompatible', () => {
		const mockStores = createMockStores( {
			metaBoxes: [
				{
					id: 'compatible-metabox',
					title: 'Compatible',
					__rtc_compatible: true,
				},
			],
		} );
		const registry = createRegistry( mockStores );

		renderHook( registry );

		expect( setCollaborationSupported ).not.toHaveBeenCalled();
	} );

	it( 'does not disable collaboration when an rtcCompatible metabox was moved to another location', () => {
		// A moved meta box is listed twice: once with the flag under the
		// location it was registered in, and once without the flag under
		// the location the user moved it to.
		const mockStores = createMockStores( {
			metaBoxes: [
				{
					id: 'moved-metabox',
					title: 'Moved',
					__rtc_compatible: true,
				},
				{ id: 'moved-metabox', title: 'Moved' },
			],
		} );
		const registry = createRegistry( mockStores );

		renderHook( registry );

		expect( setCollaborationSupported ).not.toHaveBeenCalled();
	} );

	it( 'disables collaboration when an incompatible metabox sits next to a moved rtcCompatible metabox', () => {
		const mockStores = createMockStores( {
			metaBoxes: [
				{
					id: 'moved-metabox',
					title: 'Moved',
					__rtc_compatible: true,
				},
				{ id: 'moved-metabox', title: 'Moved' },
				{ id: 'incompatible-metabox', title: 'Incompatible' },
			],
		} );
		const registry = createRegistry( mockStores );

		renderHook( registry );

		expect( setCollaborationSupported ).toHaveBeenCalledWith( false );
	} );

	it( 'does not disable collaboration when there are no metaboxes', () => {
		const mockStores = createMockStores( {
			metaBoxes: [],
		} );
		const registry = createRegistry( mockStores );

		renderHook( registry );

		expect( setCollaborationSupported ).not.toHaveBeenCalled();
	} );

	it( 'does not disable collaboration when collaboration is not enabled', () => {
		const mockStores = createMockStores( {
			isCollaborationEnabled: false,
			metaBoxes: [ { id: 'my-metabox', title: 'My Meta Box' } ],
		} );
		const registry = createRegistry( mockStores );

		renderHook( registry );

		expect( setCollaborationSupported ).not.toHaveBeenCalled();
	} );

	it( 'disables visual revisions when metaboxes are present', () => {
		const mockStores = createMockStores( {
			metaBoxes: [ { id: 'my-metabox', title: 'My Meta Box' } ],
		} );
		const registry = createRegistry( mockStores );

		renderHook( registry );

		expect( updateEditorSettings ).toHaveBeenCalledWith( {
			disableVisualRevisions: true,
		} );
	} );

	it( 'does not disable visual revisions when there are no metaboxes', () => {
		const mockStores = createMockStores( { metaBoxes: [] } );
		const registry = createRegistry( mockStores );

		renderHook( registry );

		expect( updateEditorSettings ).not.toHaveBeenCalled();
	} );
} );
