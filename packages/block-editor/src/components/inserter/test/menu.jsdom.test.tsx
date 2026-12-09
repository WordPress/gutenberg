import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { forwardRef } from '@wordpress/element';
import { useViewportMatch } from '@wordpress/compose';
import type { Block } from '@wordpress/blocks';
import InserterMenu from '../menu';

globalThis.wpVitest.mockResizeObserver();

const { onInsertBlocksMock, hideInsertionPointMock } = vi.hoisted( () => ( {
	onInsertBlocksMock: vi.fn(),
	hideInsertionPointMock: vi.fn(),
} ) );

vi.mock( import( '@wordpress/compose' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useViewportMatch: vi.fn(
			() => false
		) as unknown as typeof actual.useViewportMatch,
	};
} );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useSelect: ( () => ( {
			isZoomOutMode: false,
			hasSectionRootClientId: false,
			hasPatternSource: false,
			hasMediaCategories: false,
		} ) ) as unknown as typeof actual.useSelect,
		useDispatch: ( () => ( {
			hideInsertionPoint: hideInsertionPointMock,
		} ) ) as unknown as typeof actual.useDispatch,
	};
} );

vi.mock( import( '../hooks/use-insertion-point' ), () => ( {
	__esModule: true,
	default: () => [ null, onInsertBlocksMock, vi.fn() ],
} ) );

vi.mock( import( '../block-types-tab' ), () => ( {
	__esModule: true,
	default: forwardRef<
		HTMLDivElement,
		{ onInsert: ( blocks: Block | Block[] ) => void }
	>( ( { onInsert }, ref ) => (
		<div ref={ ref } role="region" aria-label="blocks tab">
			<span
				role="button"
				tabIndex={ 0 }
				onClick={ () => onInsert( [] ) }
				onKeyDown={ () => {} }
			>
				insert-without-button
			</span>
		</div>
	) ),
} ) );

vi.mock( import( '../block-patterns-tab' ), () => ( {
	__esModule: true,
	default: () => <div />,
} ) );

vi.mock( import( '../media-tab' ), () => ( {
	MediaTab: () => <div />,
} ) );

vi.mock( import( '../search-results' ), () => ( {
	__esModule: true,
	default: () => <div />,
} ) );

vi.mock( import( '../tips' ), () => ( {
	__esModule: true,
	default: () => <div />,
} ) );

vi.mock( import( '../preview-panel' ), () => ( {
	__esModule: true,
	default: () => <div />,
} ) );

vi.mock( import( '../../../hooks/use-zoom-out' ), () => ( {
	useZoomOut: () => {},
} ) );

describe( 'InserterMenu', () => {
	beforeEach( () => {
		vi.mocked( useViewportMatch ).mockReturnValue( false );
		onInsertBlocksMock.mockReset();
		hideInsertionPointMock.mockReset();
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'does not throw when clicking the close button without onClose', async () => {
		const user = userEvent.setup();

		render( <InserterMenu onSelect={ vi.fn() } /> );

		const closeButton = screen.getByRole( 'button', {
			name: 'Close Block Inserter',
		} );
		await expect( user.click( closeButton ) ).resolves.toBeUndefined();
	} );

	it( 'does not throw on mobile or when the blocks tab has no button on insert', async () => {
		const user = userEvent.setup();
		vi.mocked( useViewportMatch ).mockImplementation(
			( _bp, operator ) => operator === '<'
		);

		const onSelect = vi.fn();
		render(
			<InserterMenu onSelect={ onSelect } shouldFocusBlock={ false } />
		);

		const tab = screen.getByRole( 'region', { name: 'blocks tab' } );
		const querySelectorSpy = vi.spyOn( tab, 'querySelector' );

		await user.click( screen.getByText( 'insert-without-button' ) );
		// Simulate focus returning to document.body before the insertion frame runs.
		screen.getByText( 'insert-without-button' ).blur();

		await waitFor( () =>
			expect( querySelectorSpy ).toHaveBeenCalledWith( 'button' )
		);
		expect( onInsertBlocksMock ).toHaveBeenCalledTimes( 1 );
		expect( onSelect ).toHaveBeenCalledWith( [] );
	} );
} );
