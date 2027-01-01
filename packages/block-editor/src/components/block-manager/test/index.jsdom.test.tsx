import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
	getBlockType,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import { useState } from '@wordpress/element';
import BlockManager from '..';

const settings = {
	apiVersion: 3,
	category: 'media',
	attributes: {},
	save: () => null,
};

function Test( {
	hidden = [],
	isBlockSelected = true,
	onChangeHiddenVariations,
}: {
	hidden?: string[];
	isBlockSelected?: boolean;
	onChangeHiddenVariations?: ( ids: string[] ) => void;
} ) {
	const blockTypes = [
		getBlockType( 'test/embed' ),
		getBlockType( 'test/plain' ),
	] as BlockType[];
	const [ selected, setSelected ] = useState(
		blockTypes.slice( isBlockSelected ? 0 : 1 )
	);
	const [ hiddenVariations, setHiddenVariations ] = useState( hidden );
	return (
		<BlockManager
			blockTypes={ blockTypes }
			selectedBlockTypes={ selected }
			onChange={ setSelected }
			showSelectAll={ false }
			hiddenVariations={ hiddenVariations }
			onChangeHiddenVariations={
				onChangeHiddenVariations &&
				( ( ids ) => {
					setHiddenVariations( ids );
					onChangeHiddenVariations( ids );
				} )
			}
		/>
	);
}

const checkbox = ( name: string ) => screen.getByRole( 'checkbox', { name } );
const expand = () =>
	userEvent.click(
		screen.getByRole( 'button', { name: 'Embed variations' } )
	);

describe( 'BlockManager variations', () => {
	beforeAll( () => {
		registerBlockType( 'test/embed', {
			...settings,
			title: 'Embed',
			variations: [
				{ name: 'default', title: 'Embed', isDefault: true },
				{ name: 'youtube', title: 'YouTube', keywords: [ 'video' ] },
				{ name: 'spotify', title: 'Spotify' },
				{ name: 'two', title: 'Not in inserter', scope: [ 'block' ] },
			],
		} );
		registerBlockType( 'test/plain', { ...settings, title: 'Plain' } );
		registerBlockType( 'test/navigation', {
			...settings,
			title: 'Navigation',
			variations: [ { name: 'next', title: 'Next', isDefault: true } ],
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'test/embed' );
		unregisterBlockType( 'test/plain' );
		unregisterBlockType( 'test/navigation' );
	} );

	it( 'does not list variations unless they can be changed', () => {
		render( <Test /> );

		expect(
			screen.queryByRole( 'button', { name: 'Embed variations' } )
		).not.toBeInTheDocument();
	} );

	it( 'lists the variations that show in the inserter', async () => {
		render( <Test onChangeHiddenVariations={ vi.fn() } /> );
		expect( screen.getAllByRole( 'checkbox' ) ).toHaveLength( 3 );

		await expand();

		// The category, two blocks and two variations.
		expect( screen.getAllByRole( 'checkbox' ) ).toHaveLength( 5 );
		expect( checkbox( 'YouTube' ) ).toBeChecked();
		expect( checkbox( 'Spotify' ) ).toBeChecked();
	} );

	it( 'lists a default variation that is named differently from the block', async () => {
		render(
			<BlockManager
				blockTypes={ [
					getBlockType( 'test/navigation' ) as BlockType,
				] }
				selectedBlockTypes={ [] }
				onChange={ vi.fn() }
				onChangeHiddenVariations={ vi.fn() }
			/>
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Navigation variations' } )
		);

		expect( checkbox( 'Next' ) ).toBeVisible();
	} );

	it( 'hides one variation, and shows all again from the block', async () => {
		const onChange = vi.fn();
		render( <Test onChangeHiddenVariations={ onChange } /> );
		await expand();

		await userEvent.click( checkbox( 'YouTube' ) );
		expect( onChange ).toHaveBeenLastCalledWith( [ 'test/embed/youtube' ] );
		expect( checkbox( 'Embed' ) ).toBePartiallyChecked();
		expect( checkbox( 'Media' ) ).toBePartiallyChecked();

		await userEvent.click( checkbox( 'Embed' ) );
		expect( onChange ).toHaveBeenLastCalledWith( [] );
		expect( checkbox( 'Embed' ) ).toBeChecked();
		expect( checkbox( 'Media' ) ).toBeChecked();
	} );

	it( 'shows a single variation of a hidden block', async () => {
		const onChange = vi.fn();
		render(
			<Test
				isBlockSelected={ false }
				onChangeHiddenVariations={ onChange }
			/>
		);
		await expand();
		expect( checkbox( 'YouTube' ) ).not.toBeChecked();

		await userEvent.click( checkbox( 'YouTube' ) );

		expect( onChange ).toHaveBeenLastCalledWith( [ 'test/embed/spotify' ] );
		expect( checkbox( 'YouTube' ) ).toBeChecked();
		expect( checkbox( 'Spotify' ) ).not.toBeChecked();
		expect( checkbox( 'Embed' ) ).toBePartiallyChecked();
	} );

	it( 'finds variations by title and keyword', async () => {
		render( <Test onChangeHiddenVariations={ vi.fn() } /> );

		await userEvent.type( screen.getByRole( 'searchbox' ), 'video' );

		expect( checkbox( 'Embed' ) ).toBeVisible();
		expect( checkbox( 'YouTube' ) ).toBeVisible();
		expect(
			screen.queryByRole( 'checkbox', { name: 'Spotify' } )
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'checkbox', { name: 'Plain' } )
		).not.toBeInTheDocument();
	} );
} );
