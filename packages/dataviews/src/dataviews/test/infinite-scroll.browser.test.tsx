import { waitFor } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { describe, expect, it, vi } from 'vitest';
import DataViews from '../index';
import {
	LAYOUT_ACTIVITY,
	LAYOUT_GRID,
	LAYOUT_LIST,
	LAYOUT_TABLE,
} from '../../constants';
import type { View } from '../../types';

type Data = {
	id: number;
	title: string;
};

const view: View = {
	type: LAYOUT_GRID,
	search: '',
	startPosition: 1,
	perPage: 1,
	layout: {},
	filters: [],
	fields: [ 'title' ],
	titleField: 'title',
	infiniteScrollEnabled: true,
};

describe( 'DataViews browser scrolling', () => {
	it( 'loads the next page when the layout scrolls near the bottom', async () => {
		const onChangeView = vi.fn();
		const { container } = await render(
			<DataViews< Data >
				view={ view }
				onChangeView={ onChangeView }
				fields={ [
					{
						id: 'title',
						label: 'Title',
						type: 'text',
						render: ( { item } ) => (
							<div style={ { height: 200 } }>{ item.title }</div>
						),
					},
				] }
				data={ [ { id: 1, title: 'First item' } ] }
				getItemId={ ( item ) => item.id.toString() }
				paginationInfo={ { totalItems: 3, totalPages: 3 } }
				defaultLayouts={ { [ LAYOUT_GRID ]: true } }
			/>
		);

		// Direct DOM access is intentional: the production scroll listener is
		// attached to this internal layout container.
		// eslint-disable-next-line testing-library/no-node-access
		const layoutContainer = container.querySelector< HTMLDivElement >(
			'.dataviews-layout__container'
		);
		expect( layoutContainer ).toBeInstanceOf( HTMLDivElement );

		Object.assign( layoutContainer!.style, {
			height: '40px',
			overflow: 'auto',
		} );

		await waitFor( () => {
			expect( layoutContainer!.scrollHeight ).toBeGreaterThan(
				layoutContainer!.clientHeight
			);
		} );

		layoutContainer!.scrollTop = layoutContainer!.scrollHeight;

		await waitFor( () => {
			expect( onChangeView ).toHaveBeenCalledWith(
				expect.objectContaining( {
					infiniteScrollEnabled: true,
					startPosition: 2,
				} )
			);
		} );
	} );

	it.each( [
		LAYOUT_ACTIVITY,
		LAYOUT_GRID,
		LAYOUT_LIST,
		LAYOUT_TABLE,
	] as const )(
		'sets the position in the whole set on each %s item when loading starts later in the set',
		async ( layout ) => {
			const { container } = await render(
				<DataViews< Data >
					view={ {
						...view,
						type: layout,
						startPosition: 11,
						perPage: 2,
					} }
					onChangeView={ vi.fn() }
					fields={ [ { id: 'title', label: 'Title', type: 'text' } ] }
					data={ [
						{ id: 11, title: 'Eleventh item' },
						{ id: 12, title: 'Twelfth item' },
					] }
					getItemId={ ( item ) => item.id.toString() }
					paginationInfo={ { totalItems: 20, totalPages: 10 } }
					defaultLayouts={ { [ layout ]: true } }
				/>
			);

			// Direct DOM access is intentional: `aria-posinset` is the value
			// that the infinite scroll anchors and observers read.
			await waitFor( () => {
				expect(
					Array.from(
						// eslint-disable-next-line testing-library/no-node-access
						container.querySelectorAll( '[aria-posinset]' ),
						( item ) => item.getAttribute( 'aria-posinset' )
					)
				).toEqual( [ '11', '12' ] );
			} );
		}
	);
} );
