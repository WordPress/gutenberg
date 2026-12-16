import { describe, expect, it } from 'vitest';
import { listRecentDocuments, listRecentlyModified } from '../recent-documents';

const getLink = ( postType: string, id: string | number ) =>
	`/types/${ postType }/edit/${ id }`;

const page = ( id: number, modified: string, title = `Page ${ id }` ) => ( {
	id,
	modified,
	title: { rendered: title },
} );

describe( 'listRecentlyModified', () => {
	it( 'returns nothing while the records load', () => {
		expect(
			listRecentlyModified( { page: null, post: undefined } )
		).toEqual( [] );
	} );

	it( 'lists the most recently modified first, across post types', () => {
		expect(
			listRecentlyModified( {
				page: [ page( 1, '2026-01-01T10:00:00' ) ],
				post: [ page( 2, '2026-03-01T10:00:00' ) ],
				wp_block: [ page( 3, '2026-02-01T10:00:00' ) ],
			} )
		).toEqual( [
			{ postType: 'post', id: 2 },
			{ postType: 'wp_block', id: 3 },
			{ postType: 'page', id: 1 },
		] );
	} );

	it( 'lists five documents at most', () => {
		const pages = [ 1, 2, 3, 4, 5, 6 ].map( ( id ) =>
			page( id, `2026-01-0${ id }T10:00:00` )
		);
		expect( listRecentlyModified( { page: pages } ) ).toHaveLength( 5 );
	} );

	it( 'leaves out templates that were never edited on the site', () => {
		expect(
			listRecentlyModified( {
				wp_template: [
					{ id: 'theme//index', modified: '2026-03-01T10:00:00' },
					{
						id: 'theme//single',
						modified: '2026-02-01T10:00:00',
						wp_id: 12,
					},
				],
			} )
		).toEqual( [ { postType: 'wp_template', id: 'theme//single' } ] );
	} );

	it( 'leaves out records that are not the expected shape', () => {
		expect(
			listRecentlyModified( {
				page: [
					null,
					'page',
					{ id: 1 },
					{ modified: '2026-01-01T10:00:00' },
					{ id: {}, modified: '2026-01-01T10:00:00' },
					page( 2, '2026-01-02T10:00:00' ),
				],
			} )
		).toEqual( [ { postType: 'page', id: 2 } ] );
	} );
} );

describe( 'listRecentDocuments', () => {
	const records: Record< string, unknown > = {
		'page:1': page( 1, '', 'About' ),
		'page:2': page( 2, '', 'Contact' ),
		'post:3': { id: 3, title: 'Hello &amp; welcome' },
		'wp_block:4': { id: 4, title: { raw: '' } },
	};
	const getRecord = ( {
		postType,
		id,
	}: {
		postType: string;
		id: string | number;
	} ) => records[ `${ postType }:${ id }` ];

	it( 'lists the history in its own order', () => {
		const documents = listRecentDocuments( {
			history: [
				{ postType: 'post', id: 3 },
				{ postType: 'page', id: 1 },
				{ postType: 'page', id: 2 },
			],
			getRecord,
			getLink,
		} );
		expect( documents ).toEqual( [
			{
				key: 'post:3',
				postType: 'post',
				title: 'Hello & welcome',
				to: '/types/post/edit/3',
				isCurrent: false,
				isUnsaved: false,
			},
			{
				key: 'page:1',
				postType: 'page',
				title: 'About',
				to: '/types/page/edit/1',
				isCurrent: false,
				isUnsaved: false,
			},
			{
				key: 'page:2',
				postType: 'page',
				title: 'Contact',
				to: '/types/page/edit/2',
				isCurrent: false,
				isUnsaved: false,
			},
		] );
	} );

	it( 'marks the documents with changes that are not saved', () => {
		const documents = listRecentDocuments( {
			history: [
				{ postType: 'page', id: 1 },
				{ postType: 'page', id: 2 },
			],
			getRecord,
			getLink,
			unsaved: [ 'page:2', 'root:1' ],
		} );
		expect( documents.map( ( { isUnsaved } ) => isUnsaved ) ).toEqual( [
			false,
			true,
		] );
	} );

	it( 'marks the open document where it is, without moving it', () => {
		const documents = listRecentDocuments( {
			history: [
				{ postType: 'page', id: 1 },
				{ postType: 'page', id: 2 },
			],
			getRecord,
			currentKey: 'page:2',
			getLink,
		} );
		expect(
			documents.map( ( { key, isCurrent } ) => [ key, isCurrent ] )
		).toEqual( [
			[ 'page:1', false ],
			[ 'page:2', true ],
		] );
	} );

	it( 'does not list the open document when it was not edited', () => {
		const documents = listRecentDocuments( {
			history: [ { postType: 'page', id: 1 } ],
			getRecord,
			currentKey: 'page:2',
			getLink,
		} );
		expect( documents.map( ( { key } ) => key ) ).toEqual( [ 'page:1' ] );
		expect( documents[ 0 ].isCurrent ).toBe( false );
	} );

	it( 'leaves out documents without a record or a link', () => {
		const documents = listRecentDocuments( {
			history: [
				{ postType: 'page', id: 99 },
				{ postType: 'page', id: 1 },
				{ postType: 'post', id: 3 },
			],
			getRecord,
			getLink: ( postType, id ) =>
				postType === 'post' ? undefined : getLink( postType, id ),
		} );
		expect( documents.map( ( { key } ) => key ) ).toEqual( [ 'page:1' ] );
	} );

	it( 'lists five documents at most, from the start of the history', () => {
		const history = [ 1, 2, 3, 4, 5, 6 ].map( ( id ) => ( {
			postType: 'page',
			id,
		} ) );
		const documents = listRecentDocuments( {
			history,
			getRecord: ( { id } ) => page( Number( id ), '' ),
			getLink,
		} );
		expect( documents.map( ( { key } ) => key ) ).toEqual( [
			'page:1',
			'page:2',
			'page:3',
			'page:4',
			'page:5',
		] );
	} );

	it( 'names a document without a title', () => {
		const [ document ] = listRecentDocuments( {
			history: [ { postType: 'wp_block', id: 4 } ],
			getRecord,
			getLink,
		} );
		expect( document.title ).toBe( '(no title)' );
	} );
} );
