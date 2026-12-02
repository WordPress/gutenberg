import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ZoomOutModeSectionPicker from '../zoom-out-mode-section-picker';

const insertBlocks = vi.fn();
const onClickPattern = vi.fn();

vi.mock( '@wordpress/data', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/data' ) >() ),
	useDispatch: () => ( { insertBlocks } ),
} ) );

vi.mock( '@wordpress/blocks', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/blocks' ) >() ),
	createBlock: (
		name: string,
		attributes: Record< string, unknown > = {},
		innerBlocks: unknown[] = []
	) => ( { name, attributes, innerBlocks } ),
} ) );

vi.mock( '../../block-preview', () => {
	const BlockPreview = () => null;
	BlockPreview.Async = ( { children }: { children: unknown } ) => children;
	return { default: BlockPreview };
} );

const PATTERNS = [
	{ name: 'theme/hero', title: 'Hero', categories: [ 'banner' ] },
	{ name: 'theme/about', title: 'About us', categories: [ 'about' ] },
];

vi.mock( '../../inserter/hooks/use-patterns-state', () => ( {
	default: () => [ PATTERNS, [], onClickPattern ],
} ) );

vi.mock( '../../inserter/block-patterns-tab/use-pattern-categories', () => ( {
	usePatternCategories: () => [
		{ name: 'allPatterns', label: 'All' },
		{ name: 'core/starter-content', label: 'Starter content' },
		{ name: 'about', label: 'About' },
		{ name: 'banner', label: 'Banners' },
	],
} ) );

function renderPicker( props = {} ) {
	const onClose = vi.fn();
	const onViewAll = vi.fn();
	render(
		<ZoomOutModeSectionPicker
			insertionIndex={ 2 }
			onClose={ onClose }
			onViewAll={ onViewAll }
			rootClientId="root"
			{ ...props }
		/>
	);
	return { onClose, onViewAll };
}

describe( 'ZoomOutModeSectionPicker', () => {
	beforeEach( () => {
		insertBlocks.mockClear();
		onClickPattern.mockClear();
		window.ResizeObserver = class {
			observe() {}
			disconnect() {}
			unobserve() {}
		} as unknown as typeof ResizeObserver;
	} );

	test( 'lists every pattern, and the categories other than starter content', () => {
		renderPicker();

		expect(
			screen.getByRole( 'region', { name: 'Add a section' } )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Hero' } ) ).toBeVisible();
		expect(
			screen.getByRole( 'button', { name: 'About us' } )
		).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: 'Starter content' } )
		).not.toBeInTheDocument();
	} );

	test( 'shows one category at a time', async () => {
		const user = userEvent.setup();
		renderPicker();

		await user.click( screen.getByRole( 'button', { name: 'Banners' } ) );

		expect( screen.getByRole( 'button', { name: 'Hero' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: 'About us' } )
		).not.toBeInTheDocument();
	} );

	test( 'adds the picked pattern', async () => {
		const user = userEvent.setup();
		renderPicker();

		await user.click( screen.getByRole( 'button', { name: 'Hero' } ) );

		expect( onClickPattern ).toHaveBeenCalledWith(
			PATTERNS[ 0 ],
			undefined
		);
	} );

	test( 'adds a blank section where it was opened, and closes', async () => {
		const user = userEvent.setup();
		const { onClose } = renderPicker();

		await user.click(
			screen.getByRole( 'button', { name: /Start blank/ } )
		);

		expect( insertBlocks ).toHaveBeenCalledWith(
			[
				expect.objectContaining( {
					name: 'core/group',
					innerBlocks: [
						expect.objectContaining( { name: 'core/paragraph' } ),
					],
				} ),
			],
			2,
			'root'
		);
		expect( onClose ).toHaveBeenCalled();
	} );

	test( 'opens the full inserter from View all patterns', async () => {
		const user = userEvent.setup();
		const { onViewAll } = renderPicker();

		await user.click(
			screen.getByRole( 'button', { name: 'View all patterns' } )
		);

		expect( onViewAll ).toHaveBeenCalled();
	} );
} );
