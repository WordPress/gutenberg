import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSelect } from '@wordpress/data';
import { useViewportMatch } from '@wordpress/compose';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as interfaceStore } from '@wordpress/interface';
import { store as coreStore } from '@wordpress/core-data';
import { SlotFillProvider } from '@wordpress/components';
import EditPostPreferencesModal from '../';
import { store as editorStore } from '../../../store';
import { lock } from '../../../lock-unlock';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

globalThis.wpVitest.mockResizeObserver();

// This allows us to tweak the returned value on each test.
vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );
vi.mock(
	import( '@wordpress/compose' ),
	async ( importOriginal ) =>
		( {
			...( await importOriginal() ),
			useViewportMatch: vi.fn(),
		} ) as unknown as Awaited< ReturnType< typeof importOriginal > >
);

function setupActiveModal( preferences: Record< string, unknown > = {} ) {
	const user = userEvent.setup();
	const editorSelectors = {
		getCurrentPostType: () => 'post',
		getEditedPostAttribute: () => 'post',
		isPublishSidebarEnabled: () => false,
	};
	lock( editorSelectors, {
		getEditorSettings: () => ( {
			richEditingEnabled: true,
		} ),
		isCollaborationEnabledForCurrentPost: () => true,
	} );

	vi.mocked( useViewportMatch ).mockReturnValue( true );
	vi.mocked( useSelect ).mockImplementation( ( mapSelect ) => {
		if ( typeof mapSelect !== 'function' ) {
			return undefined;
		}
		return mapSelect(
			( ( store: unknown ) => {
				if ( store === interfaceStore ) {
					return {
						isModalActive: () => true,
					};
				}
				if ( store === editorStore ) {
					return editorSelectors;
				}
				if ( store === preferencesStore ) {
					return {
						get: ( _scope: string, featureName: string ) =>
							preferences[ featureName ],
					};
				}
				if ( store === coreStore ) {
					return {
						getEntityRecords: () => [],
						getPostType: () => ( { supports: {} } ),
						getThemeSupports: () => ( {} ),
					};
				}
				return {};
			} ) as never,
			null as never
		);
	} );

	render(
		<SlotFillProvider>
			<EditPostPreferencesModal />
		</SlotFillProvider>
	);

	return user;
}

describe( 'EditPostPreferencesModal', () => {
	beforeEach( () => {
		vi.mocked( useSelect ).mockReset();
		vi.mocked( useViewportMatch ).mockReset();
	} );

	it( 'should not render when the modal is not active', () => {
		vi.mocked( useSelect ).mockImplementation( () => false );
		render( <EditPostPreferencesModal /> );
		expect(
			screen.queryByRole( 'dialog', { name: 'Preferences' } )
		).not.toBeInTheDocument();
	} );

	it( 'shows collaboration notification controls', async () => {
		const user = setupActiveModal();
		await user.click( screen.getByRole( 'tab', { name: 'General' } ) );

		expect(
			await screen.findByRole( 'checkbox', {
				name: 'Collaborator joined',
			} )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'checkbox', {
				name: 'Collaborator left',
			} )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'checkbox', {
				name: 'Post updated',
			} )
		).toBeInTheDocument();
	} );

	it( 'shows the collaboration block outline control', async () => {
		const user = setupActiveModal();
		await user.click( screen.getByRole( 'tab', { name: 'General' } ) );

		expect(
			await screen.findByRole( 'checkbox', {
				name: "Outline collaborators' blocks",
			} )
		).toBeInTheDocument();
	} );
} );
