import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import usePostTerms from '../use-post-terms';

const term = {
	slug: 'post_tag',
	rest_base: 'tags',
	visibility: { publicly_queryable: true },
};
const apple = { id: 1, name: 'Apple', link: '/tag/apple' };
const pear = { id: 2, name: 'Pear', link: '/tag/pear' };
const post = { id: 42, tags: [ 2 ] };

function setup() {
	const registry = createRegistry();
	registry.register( coreStore );
	const dispatch = registry.dispatch( coreStore );
	dispatch.addEntities( [
		{ kind: 'postType', name: 'post', baseURL: '/wp/v2/posts' },
		{ kind: 'taxonomy', name: 'post_tag', baseURL: '/wp/v2/tags' },
	] );

	const query = { post: post.id, per_page: -1, context: 'view' };
	dispatch.receiveEntityRecords( 'taxonomy', term.slug, [ pear ], query );
	dispatch.finishResolution( 'getEntityRecords', [
		'taxonomy',
		term.slug,
		query,
	] );

	const render = () =>
		renderHook(
			() => usePostTerms( { postId: post.id, postType: 'post', term } ),
			{
				wrapper: ( { children } ) => (
					<RegistryProvider value={ registry }>
						{ children }
					</RegistryProvider>
				),
			}
		);
	return { registry, dispatch, render };
}

describe( 'usePostTerms', () => {
	it( 'uses saved terms without requesting the post in a Query Loop', () => {
		const { render, registry } = setup();
		const { result } = render();
		expect( result.current.postTerms ).toEqual( [ pear ] );
		expect(
			registry
				.select( coreStore )
				.hasStartedResolution( 'getEditedEntityRecord', [
					'postType',
					'post',
					post.id,
				] )
		).toBe( false );
	} );

	it( 'previews changes to the terms assigned to the edited post', () => {
		const { render, dispatch } = setup();
		dispatch.receiveEntityRecords( 'postType', 'post', post );
		dispatch.finishResolution( 'getEntityRecord', [
			'postType',
			'post',
			post.id,
		] );
		dispatch.receiveEntityRecords( 'taxonomy', term.slug, apple, {
			context: 'view',
		} );
		dispatch.finishResolution( 'getEntityRecord', [
			'taxonomy',
			term.slug,
			apple.id,
			{ context: 'view' },
		] );

		const { result } = render();
		expect( result.current.postTerms ).toEqual( [ pear ] );

		const editTags = ( tags: number[] ) => {
			act( () => {
				dispatch.editEntityRecord( 'postType', 'post', post.id, {
					tags,
				} );
			} );
		};
		editTags( [ 2, 1 ] );
		expect( result.current.postTerms ).toEqual( [ apple, pear ] );
		editTags( [] );
		expect( result.current.hasPostTerms ).toBe( false );
		editTags( [ 2 ] );
		expect( result.current.postTerms ).toEqual( [ pear ] );

		// After saving, the post can be newer than the cached terms query.
		act( () => {
			dispatch.receiveEntityRecords( 'postType', 'post', {
				...post,
				tags: [ 1 ],
			} );
		} );
		expect( result.current.postTerms ).toEqual( [ apple ] );
	} );
} );
