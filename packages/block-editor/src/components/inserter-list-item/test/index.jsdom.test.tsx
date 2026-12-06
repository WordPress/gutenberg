import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { paragraph, starFilled } from '@wordpress/icons';
import InserterListItem from '../';
import type { InserterItem } from '../../../store/types';

vi.mock( import( '@wordpress/blocks' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		createBlock: vi.fn( () => ( {
			name: 'test/block',
		} ) ) as unknown as typeof actual.createBlock,
		createBlocksFromInnerBlocksTemplate: vi.fn( () => [] ),
	};
} );

vi.mock( import( '../../inserter-draggable-blocks' ), () => ( {
	default: ( ( {
		children,
	}: {
		children: ( props: {
			draggable: boolean;
			onDragStart: () => void;
			onDragEnd: () => void;
		} ) => ReactNode;
	} ) =>
		children( {
			draggable: false,
			onDragStart: () => {},
			onDragEnd: () => {},
		} ) ) as unknown as typeof import( '../../inserter-draggable-blocks' ).default,
} ) );

vi.mock( import( '../../inserter-listbox' ), () => ( {
	InserterListboxItem: ( ( {
		children,
		className,
	}: {
		children: ReactNode;
		className?: string;
	} ) => (
		<button type="button" className={ className }>
			{ children }
		</button>
	) ) as unknown as typeof import( '../../inserter-listbox' ).InserterListboxItem,
} ) );

vi.mock( import( '../../block-icon' ), () => ( {
	default: ( () => (
		<span data-testid="block-icon" />
	) ) as unknown as typeof import( '../../block-icon' ).default,
} ) );

function setupIconWrapper( icon: InserterItem[ 'icon' ] ) {
	const item = {
		id: 'test/block',
		name: 'test/block',
		title: 'Test Block',
		icon,
		isDisabled: false,
	} as InserterItem;

	render(
		<InserterListItem
			item={ item }
			onSelect={ () => {} }
			onHover={ () => {} }
		/>
	);

	return screen.getByTestId( 'block-icon' ).parentElement;
}

describe( 'InserterListItem', () => {
	it( 'adds has-custom-background when the icon has a background color', () => {
		const iconWrapper = setupIconWrapper( {
			src: starFilled,
			background: '#7f54b3',
			foreground: '#ffffff',
		} );

		expect( iconWrapper ).toHaveClass( 'has-custom-background' );
	} );

	it( 'omits has-custom-background for plain icons without a background color', () => {
		const iconWrapper = setupIconWrapper( {
			src: paragraph,
		} );

		expect( iconWrapper ).not.toHaveClass( 'has-custom-background' );
	} );

	it( 'omits has-custom-background when only a foreground color is set', () => {
		const iconWrapper = setupIconWrapper( {
			src: starFilled,
			foreground: '#7f54b3',
		} );

		expect( iconWrapper ).not.toHaveClass( 'has-custom-background' );
	} );
} );
