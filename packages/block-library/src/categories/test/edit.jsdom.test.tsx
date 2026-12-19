import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ComponentType } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEntityRecords } from '@wordpress/core-data';
import { SlotFillProvider } from '@wordpress/components';
import { InspectorControls } from '@wordpress/block-editor';
import { Status } from '../../../../core-data/src/hooks/constants';
import {
	BlockEditContextProvider,
	mayDisplayControlsKey,
} from '../../../../block-editor/src/components/block-edit/context';

vi.mock( import( '@wordpress/block-editor' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useBlockProps: Object.assign(
			vi.fn( ( props ) => props ),
			{
				save: actual.useBlockProps.save,
			}
		),
	};
} );

vi.mock( import( '@wordpress/core-data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useEntityRecords: vi.fn(),
} ) );

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

const publicTaxonomy = {
	name: 'Categories',
	slug: 'category',
	visibility: { public: true },
	hierarchical: true,
};

const privateTaxonomy = {
	name: 'Secret',
	slug: 'secret',
	visibility: { public: false },
	hierarchical: false,
	labels: { no_terms: 'No tags' },
};

const defaultAttributes = {
	taxonomy: 'category',
	displayAsDropdown: false,
	showHierarchy: false,
	showPostCounts: false,
	showOnlyTopLevel: false,
	showEmpty: false,
	label: '',
	showLabel: true,
};

let CategoriesEdit: ComponentType< {
	attributes: typeof defaultAttributes;
	setAttributes: ( attributes: Partial< typeof defaultAttributes > ) => void;
	clientId: string;
	className: string;
} >;

let taxonomies: ( typeof publicTaxonomy )[] | null;
let terms: unknown[] | null;
let isResolvingTaxonomies: boolean | undefined;

function Edit( {
	taxonomy = 'category',
	showHierarchy = false,
	showOnlyTopLevel = false,
	attributes = {},
}: {
	taxonomy?: string;
	showHierarchy?: boolean;
	showOnlyTopLevel?: boolean;
	attributes?: Partial< typeof defaultAttributes >;
} ) {
	return (
		<SlotFillProvider>
			<BlockEditContextProvider
				value={ {
					name: 'core/categories',
					isSelected: true,
					[ mayDisplayControlsKey ]: true,
				} }
			>
				<CategoriesEdit
					attributes={ {
						...defaultAttributes,
						taxonomy,
						showHierarchy,
						showOnlyTopLevel,
						...attributes,
					} }
					className=""
					setAttributes={ vi.fn() }
					clientId="categories-test"
				/>
				<InspectorControls.Slot />
			</BlockEditContextProvider>
		</SlotFillProvider>
	);
}

describe( 'Categories taxonomy setting', () => {
	beforeAll( async () => {
		const { default: EditComponent } = await vi.importActual< {
			default: typeof CategoriesEdit;
		} >( '../edit' );
		CategoriesEdit = EditComponent;
	} );

	beforeEach( () => {
		taxonomies = [];
		terms = null;
		isResolvingTaxonomies = undefined;
		vi.mocked( useEntityRecords ).mockImplementation(
			( kind, _name, query ) => {
				const baseRecords = kind === 'root' ? taxonomies : terms;
				const records =
					kind === 'taxonomy' &&
					baseRecords &&
					query?.parent !== undefined
						? ( baseRecords as { parent?: number }[] ).filter(
								( term ) => term.parent === query.parent
							)
						: baseRecords;
				const isResolving =
					kind === 'root' && isResolvingTaxonomies !== undefined
						? isResolvingTaxonomies
						: records === null;
				return {
					records,
					isResolving,
					hasStarted: true,
					hasResolved: ! isResolving,
					status: isResolving ? Status.Resolving : Status.Success,
					totalItems: records?.length ?? null,
					totalPages: records ? 1 : null,
				};
			}
		);
	} );

	test.each( [
		{ records: [] },
		{ records: [ { ...publicTaxonomy, visibility: { public: false } } ] },
	] )(
		'omits Taxonomy from Settings and its options menu without public taxonomies: $records',
		async ( { records } ) => {
			const user = userEvent.setup();
			taxonomies = records;
			render( <Edit /> );

			expect(
				screen.queryByRole( 'combobox', { name: 'Taxonomy' } )
			).not.toBeInTheDocument();
			await user.click(
				screen.getByRole( 'button', { name: 'Settings options' } )
			);
			expect( screen.queryByText( 'Taxonomy' ) ).not.toBeInTheDocument();
			expect(
				screen.getByRole( 'menuitemcheckbox', {
					name: 'Display as dropdown',
				} )
			).toBeInTheDocument();
		}
	);

	test( 'shows Taxonomy when public taxonomies finish loading', async () => {
		const user = userEvent.setup();
		taxonomies = null;
		const { rerender } = render( <Edit /> );
		expect(
			screen.queryByRole( 'combobox', { name: 'Taxonomy' } )
		).not.toBeInTheDocument();

		taxonomies = [ publicTaxonomy ];
		rerender( <Edit /> );

		expect(
			screen.getByRole( 'combobox', { name: 'Taxonomy' } )
		).toHaveTextContent( 'Categories' );
		await user.click(
			screen.getByRole( 'button', { name: 'Settings options' } )
		);
		expect(
			screen.getByRole( 'menuitemcheckbox', { name: 'Taxonomy' } )
		).toBeInTheDocument();
	} );

	test( 'shows the no terms label and Taxonomy for an empty taxonomy that is not public', () => {
		taxonomies = [ publicTaxonomy, privateTaxonomy ];
		terms = [];
		render( <Edit taxonomy="secret" /> );

		expect( screen.getByText( 'No tags' ) ).toBeInTheDocument();
		expect(
			screen.getByRole( 'combobox', { name: 'Taxonomy' } )
		).toHaveTextContent( 'secret (unavailable)' );
	} );

	test( 'keeps nested hierarchy during a taxonomy refetch with cached records', () => {
		taxonomies = null;
		terms = [
			{
				id: 1,
				name: 'Parent',
				parent: 0,
				link: '#parent',
				count: 1,
			},
			{
				id: 2,
				name: 'Child',
				parent: 1,
				link: '#child',
				count: 1,
			},
		];

		// Initial uncached load: `taxonomy?.hierarchical` is undefined, so the list is flat.
		const { rerender } = render( <Edit showHierarchy /> );
		expect( screen.getAllByRole( 'list' ) ).toHaveLength( 1 );

		// Cached taxonomy refetch (`isResolving` is true again): hierarchy stays nested.
		taxonomies = [ publicTaxonomy ];
		isResolvingTaxonomies = true;
		rerender( <Edit showHierarchy /> );
		const lists = screen.getAllByRole( 'list' );
		expect( lists ).toHaveLength( 2 );
		expect(
			within( lists[ 1 ] ).getByRole( 'link', { name: 'Child' } )
		).toBeInTheDocument();
	} );

	test( 'keeps top-level filtering during a taxonomy refetch with cached records', () => {
		taxonomies = null;
		terms = [
			{
				id: 1,
				name: 'Parent',
				parent: 0,
				link: '#parent',
				count: 1,
			},
			{
				id: 2,
				name: 'Child',
				parent: 1,
				link: '#child',
				count: 1,
			},
		];

		// Initial uncached load: `taxonomy?.hierarchical` is undefined, so `parent: 0` is omitted.
		const { rerender } = render( <Edit showOnlyTopLevel /> );
		expect( useEntityRecords ).toHaveBeenLastCalledWith(
			'taxonomy',
			'category',
			expect.not.objectContaining( { parent: 0 } )
		);
		expect(
			screen.getByRole( 'link', { name: 'Child' } )
		).toBeInTheDocument();

		// Cached taxonomy refetch (`isResolving` is true again): `parent: 0` filter remains active.
		taxonomies = [ publicTaxonomy ];
		isResolvingTaxonomies = true;
		rerender( <Edit showOnlyTopLevel /> );
		expect( useEntityRecords ).toHaveBeenLastCalledWith(
			'taxonomy',
			'category',
			expect.objectContaining( { parent: 0 } )
		);
		expect(
			screen.getByRole( 'link', { name: 'Parent' } )
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'link', { name: 'Child' } )
		).not.toBeInTheDocument();
	} );
} );

describe( 'Categories dropdown label', () => {
	beforeAll( async () => {
		const { default: EditComponent } = await vi.importActual< {
			default: typeof CategoriesEdit;
		} >( '../edit' );
		CategoriesEdit = EditComponent;
	} );

	beforeEach( () => {
		vi.mocked( useEntityRecords ).mockImplementation( ( kind ) => {
			const records =
				kind === 'root'
					? [ publicTaxonomy ]
					: [ { id: 1, name: 'News', parent: 0, count: 1 } ];
			return {
				records,
				isResolving: false,
				hasStarted: true,
				hasResolved: true,
				status: Status.Success,
				totalItems: records.length,
				totalPages: 1,
			};
		} );
	} );

	test( 'renders the editable label inside a label element', () => {
		render(
			<Edit
				attributes={ {
					displayAsDropdown: true,
					showLabel: true,
					label: 'Topics',
				} }
			/>
		);

		// The editable text is a <span> inside a <label>, so `label` element
		// styles apply in the editor like on the front end.
		expect(
			screen.getByText( 'Topics', {
				selector: 'label.wp-block-categories__label > span',
			} )
		).toBe( screen.getByRole( 'textbox', { name: 'Label text' } ) );
	} );
} );
