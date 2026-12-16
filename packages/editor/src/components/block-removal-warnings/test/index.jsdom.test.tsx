import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { render } from '@testing-library/react';
import { getBlockType } from '@wordpress/blocks';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { store as editorStore } from '../../../store';
import BlockRemovalWarnings from '../';

interface BlockRemovalRule {
	postTypes?: string[];
	callback: (
		blocks: Array< { name: string } >
	) => string | Record< string, unknown > | undefined;
}

let capturedRules: BlockRemovalRule[] = [];

vi.mock( '@wordpress/data', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/data' ) >() ),
	useSelect: vi.fn(),
} ) );

vi.mock( '@wordpress/blocks', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/blocks' ) >() ),
	getBlockType: vi.fn(),
} ) );

vi.mock( '../../../lock-unlock', async ( importOriginal ) => {
	const actual =
		await importOriginal< typeof import( '../../../lock-unlock' ) >();
	return {
		...actual,
		unlock: ( object: unknown ) => {
			const unlocked = actual.unlock( object ) as Record<
				string,
				unknown
			>;
			if ( unlocked && 'BlockRemovalWarningModal' in unlocked ) {
				return {
					...unlocked,
					BlockRemovalWarningModal: ( {
						rules,
					}: {
						rules: BlockRemovalRule[];
					} ) => {
						capturedRules = rules;
						return null;
					},
				};
			}
			return unlocked;
		},
	};
} );

interface MockStoreState {
	postType: string;
	postId?: string;
	template?: {
		slug?: string;
		title?: string | { rendered?: string };
	};
	defaultTemplateTypes?: Array< {
		slug: string;
		title: string;
		description?: string;
	} >;
}

function setupSelectors( state: MockStoreState ) {
	( useSelect as Mock ).mockImplementation(
		( mapSelect: ( select: ( store: unknown ) => unknown ) => unknown ) => {
			const select = ( store: unknown ) => {
				if ( store === editorStore ) {
					return {
						getCurrentPostType: () => state.postType,
						getCurrentPostId: () => state.postId,
					};
				}
				if ( store === coreStore ) {
					return {
						getEditedEntityRecord: () => state.template,
						getCurrentTheme: () => ( {
							default_template_types:
								state.defaultTemplateTypes ?? [],
						} ),
					};
				}
				return {};
			};
			return mapSelect( select );
		}
	);
}

describe( 'BlockRemovalWarnings', () => {
	beforeEach( () => {
		capturedRules = [];
		vi.clearAllMocks();
		( getBlockType as Mock ).mockImplementation( ( name: string ) => {
			const titles: Record< string, string > = {
				'core/query': 'Query Loop',
				'core/post-template': 'Post Template',
				'core/group': 'Group',
			};
			return titles[ name ] ? { title: titles[ name ] } : undefined;
		} );
	} );

	it( 'uses block title and template title for a single template block in wp_template', () => {
		setupSelectors( {
			postType: 'wp_template',
			postId: 'twentytwentyfive//single',
			template: { slug: 'single', title: 'single' },
			defaultTemplateTypes: [ { slug: 'single', title: 'Single Posts' } ],
		} );

		render( <BlockRemovalWarnings /> );

		expect( capturedRules ).toHaveLength( 1 );
		expect(
			capturedRules[ 0 ].callback( [ { name: 'core/query' } ] )
		).toBe(
			'Deleting the "Query Loop" block will stop your post or page content from displaying on the "Single Posts" template. It is not recommended.'
		);
	} );

	it( 'uses singular wording and template block title when deleting a wrapper containing one template block', () => {
		setupSelectors( {
			postType: 'wp_template',
			postId: 'twentytwentyfive//single',
			template: { slug: 'single', title: 'Single Posts' },
		} );

		render( <BlockRemovalWarnings /> );

		expect(
			capturedRules[ 0 ].callback( [
				{ name: 'core/group' },
				{ name: 'core/query' },
			] )
		).toBe(
			'Deleting the "Query Loop" block will stop your post or page content from displaying on the "Single Posts" template. It is not recommended.'
		);
	} );

	it( 'uses plural wording with comma separated titles for multiple distinct template blocks', () => {
		setupSelectors( {
			postType: 'wp_template',
			postId: 'twentytwentyfive//single',
			template: { slug: 'single', title: 'Single Posts' },
		} );

		render( <BlockRemovalWarnings /> );

		expect(
			capturedRules[ 0 ].callback( [
				{ name: 'core/query' },
				{ name: 'core/post-template' },
			] )
		).toBe(
			'Deleting these blocks (Query Loop, Post Template) will stop your post or page content from displaying on the "Single Posts" template. It is not recommended.'
		);
	} );

	it( 'uses plural wording with deduplicated titles when deleting duplicate template blocks', () => {
		setupSelectors( {
			postType: 'wp_template',
			postId: 'twentytwentyfive//single',
			template: { slug: 'single', title: 'Single Posts' },
		} );

		render( <BlockRemovalWarnings /> );

		expect(
			capturedRules[ 0 ].callback( [
				{ name: 'core/query' },
				{ name: 'core/query' },
			] )
		).toBe(
			'Deleting these blocks (Query Loop) will stop your post or page content from displaying on the "Single Posts" template. It is not recommended.'
		);
	} );

	it( 'falls back to "on this template" wording for wp_template_part', () => {
		setupSelectors( {
			postType: 'wp_template_part',
			postId: 'twentytwentyfive//header',
			template: { slug: 'header', title: 'Header' },
		} );

		render( <BlockRemovalWarnings /> );

		expect(
			capturedRules[ 0 ].callback( [ { name: 'core/query' } ] )
		).toBe(
			'Deleting the "Query Loop" block will stop your post or page content from displaying on this template. It is not recommended.'
		);
	} );

	it( 'falls back to "on this template" wording when template title is missing', () => {
		setupSelectors( {
			postType: 'wp_template',
			postId: 'twentytwentyfive//single',
			template: undefined,
		} );

		render( <BlockRemovalWarnings /> );

		expect(
			capturedRules[ 0 ].callback( [
				{ name: 'core/query' },
				{ name: 'core/post-template' },
			] )
		).toBe(
			'Deleting these blocks (Query Loop, Post Template) will stop your post or page content from displaying on this template. It is not recommended.'
		);
	} );

	it( 'falls back to block name when getBlockType returns undefined', () => {
		( getBlockType as Mock ).mockReturnValue( undefined );
		setupSelectors( {
			postType: 'wp_template',
			postId: 'twentytwentyfive//single',
			template: { slug: 'single', title: 'Single Posts' },
		} );

		render( <BlockRemovalWarnings /> );

		expect(
			capturedRules[ 0 ].callback( [ { name: 'core/query' } ] )
		).toBe(
			'Deleting the "core/query" block will stop your post or page content from displaying on the "Single Posts" template. It is not recommended.'
		);
	} );

	it( 'preserves the structured confirmation warning for core/post-content', () => {
		setupSelectors( {
			postType: 'wp_template',
			postId: 'twentytwentyfive//single',
			template: { slug: 'single', title: 'Single Posts' },
		} );

		render( <BlockRemovalWarnings /> );

		expect(
			capturedRules[ 0 ].callback( [ { name: 'core/post-content' } ] )
		).toEqual( {
			description:
				'This block displays the content of posts and pages using this template.',
			warning:
				'If you delete it, posts or pages using this template will not display any content.',
			subtext: 'Visitors will see blank pages.',
			requireConfirmation: true,
		} );
	} );
} );
