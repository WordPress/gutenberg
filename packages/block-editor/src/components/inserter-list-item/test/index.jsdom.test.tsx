import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { registerBlockType, unregisterBlockType } from '@wordpress/blocks';
import InserterListItem from '..';
import InserterListbox, { InserterListboxGroup } from '../../inserter-listbox';
import type { InserterListItemProps } from '../types';

const title = 'Recent posts';

async function renderItem( highlight?: string ) {
	render(
		<InserterListbox>
			<InserterListboxGroup>
				<InserterListItem
					item={
						{
							id: 'test/block',
							name: 'test/block',
							title,
						} as InserterListItemProps[ 'item' ]
					}
					onSelect={ vi.fn() }
					onHover={ vi.fn() }
					isDraggable={ false }
					isFirst
					highlight={ highlight }
				/>
			</InserterListboxGroup>
		</InserterListbox>
	);
	// The listbox registers its items asynchronously.
	await act( () => Promise.resolve() );
	return screen.getByRole( 'option', { name: title } );
}

describe( 'InserterListItem', () => {
	beforeAll( () => {
		registerBlockType( 'test/block', {
			apiVersion: 3,
			title,
			category: 'text',
			attributes: {},
			save: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'test/block' );
	} );

	it( 'highlights the search term in the title', async () => {
		await renderItem( 'post' );

		expect(
			screen.getByText( 'post', { selector: 'mark' } )
		).toBeInTheDocument();
	} );

	it.each( [ undefined, '', '  ' ] )(
		'truncates the title without a search term (%j)',
		async ( highlight ) => {
			await renderItem( highlight );

			expect( screen.getByText( title ) ).toHaveStyle( {
				'--wp-components-truncate-lines': '3',
			} );
		}
	);
} );
