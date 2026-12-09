import { describe, expect, it } from 'vitest';
import { listRecentDocuments } from '../recent-documents';

const getLink = ( postType: string, id: string | number ) =>
	`/types/${ postType }/edit/${ id }`;

const page = ( id: number, modified: string, title = `Page ${ id }` ) => ( {
	id,
	modified,
	title: { rendered: title },
} );

describe( 'listRecentDocuments', () => {
	it( 'returns nothing while the records load', () => {
		expect(
			listRecentDocuments( {
				records: { page: null, post: undefined },
				getLink,
			} )
		).toEqual( [] );
	} );

	it( 'lists the most recently modified first, across post types', () => {
		const documents = listRecentDocuments( {
			records: {
				page: [ page( 1, '2026-01-01T10:00:00' ) ],
				post: [ page( 2, '2026-03-01T10:00:00' ) ],
				wp_block: [ page( 3, '2026-02-01T10:00:00' ) ],
			},
			getLink,
		} );
		expect( documents.map( ( { key } ) => key ) ).toEqual( [
			'post:2',
			'wp_block:3',
			'page:1',
		] );
		expect( documents[ 0 ] ).toEqual( {
			key: 'post:2',
			postType: 'post',
			title: 'Page 2',
			to: '/types/post/edit/2',
			isCurrent: false,
		} );
	} );

	it( 'lists five documents at most, the open one included', () => {
		const pages = [ 1, 2, 3, 4, 5, 6 ].map( ( id ) =>
			page( id, `2026-01-0${ id }T10:00:00` )
		);
		expect(
			listRecentDocuments( { records: { page: pages }, getLink } )
		).toHaveLength( 5 );

		const documents = listRecentDocuments( {
			records: { page: pages },
			current: { postType: 'post', id: 9, record: { title: 'Open' } },
			getLink,
		} );
		expect( documents ).toHaveLength( 5 );
		expect( documents[ 0 ].key ).toBe( 'post:9' );
	} );

	it( 'puts the open document first, once, whenever it was modified', () => {
		const documents = listRecentDocuments( {
			records: {
				page: [
					page( 1, '2026-03-01T10:00:00' ),
					page( 2, '2026-01-01T10:00:00' ),
				],
			},
			current: {
				postType: 'page',
				id: 2,
				record: { title: 'Edited title' },
			},
			getLink,
		} );
		expect(
			documents.map( ( { key, isCurrent } ) => [ key, isCurrent ] )
		).toEqual( [
			[ 'page:2', true ],
			[ 'page:1', false ],
		] );
		expect( documents[ 0 ].title ).toBe( 'Edited title' );
	} );

	it( 'leaves the open document out until its record has loaded', () => {
		const documents = listRecentDocuments( {
			records: { page: [ page( 2, '2026-01-01T10:00:00' ) ] },
			current: { postType: 'page', id: 2, record: false },
			getLink,
		} );
		expect( documents ).toEqual( [] );
	} );

	it( 'only lists templates that were edited on the site', () => {
		const documents = listRecentDocuments( {
			records: {
				wp_template: [
					{
						id: 'theme//index',
						modified: '2026-03-01T10:00:00',
						title: { rendered: 'Index' },
					},
					{
						id: 'theme//single',
						modified: '2026-02-01T10:00:00',
						title: { rendered: 'Single' },
						wp_id: 12,
					},
				],
			},
			getLink,
		} );
		expect( documents.map( ( { key } ) => key ) ).toEqual( [
			'wp_template:theme//single',
		] );
	} );

	it( 'leaves out records without an id, a date or a link', () => {
		const documents = listRecentDocuments( {
			records: {
				page: [
					null,
					{ modified: '2026-03-01T10:00:00' },
					{ id: 3 },
					page( 4, '2026-03-01T10:00:00' ),
				],
				post: [ page( 5, '2026-03-01T10:00:00' ) ],
			},
			getLink: ( postType, id ) =>
				postType === 'page' ? getLink( postType, id ) : undefined,
		} );
		expect( documents.map( ( { key } ) => key ) ).toEqual( [ 'page:4' ] );
	} );

	it( 'decodes titles and names a document without one', () => {
		const documents = listRecentDocuments( {
			records: {
				page: [
					page( 1, '2026-03-01T10:00:00', 'Fish &amp; chips' ),
					{ id: 2, modified: '2026-02-01T10:00:00', title: {} },
				],
			},
			getLink,
		} );
		expect( documents.map( ( { title } ) => title ) ).toEqual( [
			'Fish & chips',
			'(no title)',
		] );
	} );
} );
