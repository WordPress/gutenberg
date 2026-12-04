import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useSelect, useDispatch } from '@wordpress/data';
import { createElement } from '@wordpress/element';
import PostRevisionsTimeline from '../';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

vi.mock( '@wordpress/data', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/data' ) >() ),
	useSelect: vi.fn(),
	useDispatch: vi.fn(),
} ) );

vi.mock( '../author-field', () => ( {
	default: {
		id: 'author',
		label: 'Author',
		getValue: ( {
			item,
		}: {
			item?: { _embedded?: { author?: { name?: string }[] } };
		} ) => item?._embedded?.author?.[ 0 ]?.name,
		render: ( {
			item,
		}: {
			item?: { _embedded?: { author?: { name?: string }[] } };
		} ) => {
			const authorName = item?._embedded?.author?.[ 0 ]?.name;

			return createElement(
				'span',
				null,
				createElement(
					'span',
					{ 'aria-hidden': 'true' },
					'Author icon'
				),
				createElement( 'span', null, authorName )
			);
		},
	},
} ) );

vi.mock( '@wordpress/dataviews', async ( importOriginal ) => {
	interface MockField {
		id: string;
		label: string;
		getValue?: ( args: { item: Record< string, unknown > } ) => string;
		render?: ( args: {
			item: Record< string, unknown >;
			field: MockField;
		} ) => ReturnType< typeof createElement >;
	}
	const DataViewsPicker = ( {
		data,
		fields,
		getItemId,
		selection,
	}: {
		data: Record< string, unknown >[];
		fields: MockField[];
		getItemId: ( item: Record< string, unknown > ) => string;
		selection: string[];
	} ) => {
		const titleField = fields.find( ( field ) => field.id === 'date' );

		return (
			<div>
				{ data.map( ( item ) => (
					<div
						key={ getItemId( item ) }
						role="option"
						aria-label={ titleField?.getValue?.( { item } ) }
						aria-selected={ selection.includes(
							getItemId( item )
						) }
					>
						{ fields.map( ( field ) => {
							const normalizedField = {
								id: field.id,
								label: field.label,
								render: field.render,
							};

							return normalizedField.render ? (
								<div key={ normalizedField.id }>
									<normalizedField.render
										item={ item }
										field={ normalizedField }
									/>
								</div>
							) : null;
						} ) }
					</div>
				) ) }
			</div>
		);
	};
	DataViewsPicker.Layout = () => null;
	DataViewsPicker.Footer = () => null;

	return {
		...( await importOriginal<
			typeof import( '@wordpress/dataviews' )
		>() ),
		DataViewsPicker: DataViewsPicker as never,
		filterSortAndPaginate: ( ( data: unknown[] ) => ( {
			data,
			paginationInfo: { totalItems: data.length, totalPages: 1 },
		} ) ) as never,
	};
} );

vi.mock( '../../../lock-unlock', () => ( {
	unlock: ( object: Record< string, unknown > ) => {
		return {
			...object,
			registerPrivateActions: vi.fn(),
			registerPrivateSelectors: vi.fn(),
		};
	},
} ) );

vi.mock( '../../post-content-information', () => ( {
	PostContentInformationUI: () => null,
} ) );

describe( 'PostRevisionsTimeline', () => {
	let getCurrentRevision: ReturnType< typeof vi.fn >;

	beforeEach( () => {
		const revisions = [
			{
				id: 3,
				date: '2026-07-07T12:00:00',
				author: 1,
				slug: '10-autosave-v1',
				content: { raw: 'Autosaved content' },
				_embedded: { author: [ { id: 1, name: 'Alice' } ] },
			},
			{
				id: 2,
				date: '2026-07-07T11:00:00',
				author: 2,
				slug: '10-revision-v1',
				content: { raw: 'Current revision content' },
				_embedded: { author: [ { id: 2, name: 'Bob' } ] },
			},
			{
				id: 1,
				date: '2026-07-07T10:00:00',
				author: 1,
				slug: '10-revision-v1',
				content: { raw: 'Older revision content' },
				_embedded: { author: [ { id: 1, name: 'Alice' } ] },
			},
		];
		const users: Record< number, { name: string } > = {
			1: { name: 'Alice' },
			2: { name: 'Bob' },
		};

		getCurrentRevision = vi.fn( () => revisions[ 0 ] );

		vi.mocked( useSelect ).mockImplementation( ( mapSelect ) => {
			if ( typeof mapSelect === 'function' ) {
				return mapSelect(
					( () => ( {
						getCurrentPostType: () => 'post',
						getCurrentRevisionId: () => 3,
						getCurrentRevision,
						getRevisionPage: () => 1,
						getPageRevisions: () => revisions,
						getCurrentPostLastRevisionId: () => 2,
						getEntityConfig: () => ( { revisionKey: 'id' } ),
						getEntityRecord: (
							_kind: string,
							_name: string,
							id: number
						) => users[ id ],
					} ) ) as never,
					null as never
				);
			}
			return undefined;
		} );
		vi.mocked( useDispatch ).mockReturnValue( {
			setCurrentRevisionId: vi.fn(),
		} as never );
	} );

	it( 'keeps the author field intact and labels autosaves', () => {
		render( <PostRevisionsTimeline /> );

		expect( screen.getAllByText( 'Author icon' ) ).toHaveLength( 3 );
		expect( screen.getAllByText( 'Alice' ) ).toHaveLength( 2 );
		expect( screen.getByText( 'Bob' ) ).toBeVisible();
		expect( screen.getByText( 'Autosave' ) ).toBeVisible();
		expect( screen.getAllByRole( 'option' )[ 0 ] ).toHaveAccessibleName(
			/Autosave/
		);
		expect( screen.getAllByRole( 'option' )[ 1 ] ).not.toHaveAccessibleName(
			/Autosave/
		);
		expect( screen.queryByText( 'Current' ) ).not.toBeInTheDocument();
		expect(
			screen.queryByText( 'Revision by Alice' )
		).not.toBeInTheDocument();
		expect(
			screen.queryByText( 'Current Revision by Bob' )
		).not.toBeInTheDocument();
		expect( getCurrentRevision ).not.toHaveBeenCalled();
	} );
} );
