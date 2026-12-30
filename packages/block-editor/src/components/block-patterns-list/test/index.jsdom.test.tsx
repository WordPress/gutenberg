import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import BlockPatternsList from '../';
import type { BlockPatternsListPattern } from '../types';

vi.mock( import( '../../block-preview' ), () => {
	const MockBlockPreview = ( {
		viewportWidth,
	}: {
		viewportWidth?: number;
	} ) => (
		<div
			className="block-editor-block-preview__container"
			data-testid="block-preview"
			data-viewport-width={ viewportWidth }
		/>
	);
	MockBlockPreview.Async = ( { children }: { children: ReactNode } ) => (
		<>{ children }</>
	);
	return {
		default: MockBlockPreview,
	} as unknown as typeof import( '../../block-preview' );
} );

vi.mock(
	import( '../../inserter-draggable-blocks' ),
	() =>
		( {
			default: ( {
				children,
			}: {
				children: ( props: {
					draggable: boolean;
					onDragStart: () => void;
					onDragEnd: () => void;
				} ) => ReactNode;
			} ) =>
				children( {
					draggable: true,
					onDragStart: () => {},
					onDragEnd: () => {},
				} ),
		} ) as unknown as typeof import( '../../inserter-draggable-blocks' )
);

interface MockObserverInstance {
	callback: IntersectionObserverCallback;
	elements: Set< Element >;
	options?: IntersectionObserverInit;
	disconnect: ReturnType< typeof vi.fn >;
	observe: ReturnType< typeof vi.fn >;
	unobserve: ReturnType< typeof vi.fn >;
}

const samplePatterns: BlockPatternsListPattern[] = [
	{ name: 'pattern-1', title: 'Pattern 1', blocks: [], viewportWidth: 1200 },
	{ name: 'pattern-2', title: 'Pattern 2', blocks: [], viewportWidth: 1200 },
];

describe( 'BlockPatternsList', () => {
	const originalIntersectionObserver = window.IntersectionObserver;
	let observers: MockObserverInstance[];

	function triggerIntersection(
		observer: MockObserverInstance,
		element: Element,
		isIntersecting: boolean
	) {
		act( () => {
			observer.callback(
				[
					{
						target: element,
						isIntersecting,
					} as IntersectionObserverEntry,
				],
				observer as unknown as IntersectionObserver
			);
		} );
	}

	beforeEach( () => {
		observers = [];
		window.IntersectionObserver = class {
			callback: IntersectionObserverCallback;
			elements = new Set< Element >();
			options?: IntersectionObserverInit;
			observe = vi.fn( ( element: Element ) => {
				this.elements.add( element );
			} );
			unobserve = vi.fn( ( element: Element ) => {
				this.elements.delete( element );
			} );
			disconnect = vi.fn( () => {
				this.elements.clear();
			} );

			constructor(
				callback: IntersectionObserverCallback,
				options?: IntersectionObserverInit
			) {
				this.callback = callback;
				this.options = options;
				observers.push( this );
			}
		} as unknown as typeof window.IntersectionObserver;
	} );

	afterEach( () => {
		window.IntersectionObserver = originalIntersectionObserver;
	} );

	it( 'defers offscreen pattern previews and unmounts previews that leave the viewport while preserving height', () => {
		const onClickPattern = vi.fn();
		const { unmount } = render(
			<BlockPatternsList
				blockPatterns={ samplePatterns }
				onClickPattern={ onClickPattern }
				deferOffscreenPreviews
			/>
		);

		expect( observers ).toHaveLength( 1 );
		const observer = observers[ 0 ];
		expect( observer.options ).toEqual( {
			root: null,
			rootMargin: '200px 0px',
		} );

		const listItems = Array.from( observer.elements );
		expect( listItems ).toHaveLength( 2 );

		// No previews are mounted before intersection.
		expect( screen.queryAllByTestId( 'block-preview' ) ).toHaveLength( 0 );
		expect(
			screen.getByRole( 'option', { name: 'Pattern 1' } )
		).toContainHTML(
			'class="block-editor-block-patterns-list__item is-placeholder"'
		);

		// Offscreen options remain accessible and clickable.
		fireEvent.click( screen.getByRole( 'option', { name: 'Pattern 2' } ) );
		expect( onClickPattern ).toHaveBeenCalledWith(
			samplePatterns[ 1 ],
			[]
		);

		// First pattern enters the viewport.
		triggerIntersection( observer, listItems[ 0 ], true );
		const previewContainer = screen.getByTestId( 'block-preview' );

		// Simulate measured preview height before scrolling out of view.
		vi.spyOn( previewContainer, 'getBoundingClientRect' ).mockReturnValue( {
			height: 240,
			width: 180,
			top: 0,
			left: 0,
			bottom: 240,
			right: 180,
			x: 0,
			y: 0,
			toJSON: () => {},
		} );

		// Leaving the viewport unmounts the preview and keeps its height.
		triggerIntersection( observer, listItems[ 0 ], false );
		expect( screen.queryAllByTestId( 'block-preview' ) ).toHaveLength( 0 );
		expect(
			screen.getByRole( 'option', { name: 'Pattern 1' } )
		).toContainHTML( 'style="height: 240px; min-height: 0px;"' );

		// Re-entering the viewport remounts the preview.
		triggerIntersection( observer, listItems[ 0 ], true );
		expect( screen.getAllByTestId( 'block-preview' ) ).toHaveLength( 1 );

		unmount();
		expect( observer.disconnect ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps a pattern preview mounted while dragging even if it leaves the viewport', () => {
		render(
			<BlockPatternsList
				blockPatterns={ [ samplePatterns[ 0 ] ] }
				onClickPattern={ vi.fn() }
				isDraggable
				deferOffscreenPreviews
			/>
		);

		const observer = observers[ 0 ];
		const [ listItem ] = Array.from( observer.elements );

		triggerIntersection( observer, listItem, true );
		expect( screen.getAllByTestId( 'block-preview' ) ).toHaveLength( 1 );

		fireEvent.dragStart( listItem );
		triggerIntersection( observer, listItem, false );
		expect( screen.getAllByTestId( 'block-preview' ) ).toHaveLength( 1 );

		fireEvent.dragEnd( listItem );
		expect( screen.queryAllByTestId( 'block-preview' ) ).toHaveLength( 0 );
	} );

	it( 'observes relative to the scrolling modal container when one exists', async () => {
		render(
			<div data-testid="scroll-container" style={ { overflowY: 'auto' } }>
				<BlockPatternsList
					blockPatterns={ samplePatterns }
					onClickPattern={ vi.fn() }
					deferOffscreenPreviews
				/>
			</div>
		);

		await waitFor( () => {
			expect( observers ).toHaveLength( 1 );
			expect( observers[ 0 ].options?.root ).toBe(
				screen.getByTestId( 'scroll-container' )
			);
		} );
	} );

	it( 'renders previews immediately when IntersectionObserver is unavailable', async () => {
		// @ts-expect-error Simulate environments without IntersectionObserver.
		window.IntersectionObserver = undefined;

		render(
			<BlockPatternsList
				blockPatterns={ samplePatterns }
				onClickPattern={ vi.fn() }
				deferOffscreenPreviews
			/>
		);

		await waitFor( () => {
			expect( screen.getAllByTestId( 'block-preview' ) ).toHaveLength(
				2
			);
		} );
	} );

	it( 'renders previews immediately by default', async () => {
		render(
			<BlockPatternsList
				blockPatterns={ samplePatterns }
				onClickPattern={ vi.fn() }
			/>
		);

		expect( observers ).toHaveLength( 0 );
		await waitFor( () => {
			expect( screen.getAllByTestId( 'block-preview' ) ).toHaveLength(
				2
			);
		} );
	} );
} );
