import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import apiFetch from '@wordpress/api-fetch';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as interfaceStore } from '@wordpress/interface';
import { store as noticesStore } from '@wordpress/notices';
import { store as preferencesStore } from '@wordpress/preferences';
import RevisionsHeader from '../revisions-header';
import { store as editorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

// Render only the header controls that these tests use.
vi.mock( import( '../../header/header-skeleton' ), () => ( {
	default: ( ( { settings }: { settings: React.ReactNode } ) => (
		<div>{ settings }</div>
	) ) as never,
} ) );
vi.mock( import( '../../more-menu' ), () => ( {
	default: ( () => null ) as never,
} ) );
vi.mock( import( '../../post-preview-button' ), () => ( {
	default: ( () => null ) as never,
} ) );
vi.mock( import( '../revisions-slider' ), () => ( {
	default: ( () => null ) as never,
} ) );

const postId = 44;
const revisionId = 12;

const isRevisionRequest = ( path: string ) =>
	path.startsWith( `/wp/v2/posts/${ postId }/revisions/${ revisionId }` );

/**
 * Renders the header for a post with unsaved edits in revisions mode, and
 * records the paths of the requests it makes.
 *
 * @param status The saved status of the post.
 * @param edits  The unsaved edits.
 * @return The registry and the paths of the requests made.
 */
function renderHeader(
	status: string,
	edits: Record< string, unknown > = { content: 'unsaved content' }
) {
	const requestedPaths: string[] = [];
	// The revision request never finishes, so a restore stops there.
	apiFetch.setFetchHandler( async ( { path } ) => {
		requestedPaths.push( path! );
		if ( isRevisionRequest( path! ) ) {
			return new Promise( () => {} );
		}
		return [];
	} );

	const registry = createRegistry();
	registry.register( blockEditorStore );
	registry.register( coreStore );
	registry.register( editorStore );
	registry.register( interfaceStore );
	registry.register( noticesStore );
	registry.register( preferencesStore );
	registry.dispatch( coreStore ).addEntities( [
		{
			kind: 'postType',
			name: 'post',
			baseURL: '/wp/v2/posts',
			transientEdits: { blocks: true, selection: true },
			mergedEdits: { meta: true },
			rawAttributes: [ 'title', 'excerpt', 'content' ],
			getRevisionsUrl: (
				parentId: number | string,
				id?: number | string
			) => `/wp/v2/posts/${ parentId }/revisions${ id ? '/' + id : '' }`,
		},
	] );
	const post = {
		id: postId,
		type: 'post',
		title: 'Saved title',
		content: 'saved content',
		excerpt: '',
		status,
	};
	registry
		.dispatch( coreStore )
		.receiveEntityRecords( 'postType', 'post', post );
	registry.dispatch( editorStore ).setupEditor( post, edits );
	unlock( registry.dispatch( editorStore ) ).setCurrentRevisionId(
		revisionId
	);

	render(
		<RegistryProvider value={ registry }>
			<RevisionsHeader showDiff={ false } onToggleDiff={ () => {} } />
		</RegistryProvider>
	);

	return { registry, requestedPaths };
}

describe( 'RevisionsHeader', () => {
	it( 'asks before restoring a revision over unsaved changes of a published post', async () => {
		const user = userEvent.setup();
		const { registry, requestedPaths } = renderHeader( 'publish' );

		await user.click( screen.getByRole( 'button', { name: 'Restore' } ) );

		const dialog = screen.getByRole( 'dialog' );
		expect( dialog ).toHaveTextContent(
			'Are you sure you want to restore this revision? Any unsaved changes will be lost.'
		);
		expect( requestedPaths.filter( isRevisionRequest ) ).toHaveLength( 0 );

		await user.click( screen.getByRole( 'button', { name: 'Cancel' } ) );

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		expect( requestedPaths.filter( isRevisionRequest ) ).toHaveLength( 0 );
		expect( registry.select( editorStore ).getEditedPostContent() ).toBe(
			'unsaved content'
		);
	} );

	it( 'restores the revision of a published post when confirmed', async () => {
		const user = userEvent.setup();
		const { requestedPaths } = renderHeader( 'publish' );

		await user.click( screen.getByRole( 'button', { name: 'Restore' } ) );
		await user.click(
			within( screen.getByRole( 'dialog' ) ).getByRole( 'button', {
				name: 'Restore',
			} )
		);

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		await waitFor( () =>
			expect( requestedPaths.filter( isRevisionRequest ) ).toHaveLength(
				1
			)
		);
	} );

	it( 'restores the revision of a published post without asking when only fields the restore saves are edited', async () => {
		const user = userEvent.setup();
		// The block list stays in the edits after a content change is saved.
		const { requestedPaths } = renderHeader( 'publish', {
			blocks: [],
			categories: [ 3 ],
		} );

		await user.click( screen.getByRole( 'button', { name: 'Restore' } ) );

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		await waitFor( () =>
			expect( requestedPaths.filter( isRevisionRequest ) ).toHaveLength(
				1
			)
		);
	} );

	it( 'restores the revision of a draft without asking, as its unsaved changes are saved first', async () => {
		const user = userEvent.setup();
		const { requestedPaths } = renderHeader( 'draft' );

		await user.click( screen.getByRole( 'button', { name: 'Restore' } ) );

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		await waitFor( () =>
			expect( requestedPaths.filter( isRevisionRequest ) ).toHaveLength(
				1
			)
		);
	} );
} );
