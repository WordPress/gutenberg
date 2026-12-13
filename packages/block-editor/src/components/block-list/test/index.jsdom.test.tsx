import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import {
	getDefaultBlockName,
	registerBlockType,
	setDefaultBlockName,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { DataRegistry } from '@wordpress/data';
import { dispatch, useRegistry } from '@wordpress/data';
import BlockList from '../';
import { useBlockProps } from '../use-block-props';
import { BlockEditorProvider } from '../../provider';
import { unlock } from '../../../lock-unlock';
import { store as blockEditorStore } from '../../../store';

type ObserverCallback = (
	entries: Array<
		Pick< IntersectionObserverEntry, 'target' | 'isIntersecting' >
	>
) => void;

function entry( clientId: string, isIntersecting: boolean ) {
	const target = document.createElement( 'div' );
	target.setAttribute( 'data-block', clientId );
	return { target, isIntersecting };
}

describe( 'BlockList visibility updates', () => {
	let observerCallback: ObserverCallback | undefined;
	const originalObserver = window.IntersectionObserver;

	beforeEach( () => {
		vi.useFakeTimers();
		observerCallback = undefined;
		window.IntersectionObserver = class {
			constructor( callback: ObserverCallback ) {
				observerCallback = callback;
			}
			observe() {}
			unobserve() {}
			disconnect() {}
		} as unknown as typeof window.IntersectionObserver;
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		window.IntersectionObserver = originalObserver;
	} );

	it( 'sends only the reports queued since the last flush', () => {
		// The spy has to be in place before rendering, because the block list
		// gets the action from the registry when it renders. Using the default
		// registry lets the test reach the same actions object.
		const setBlockVisibility = vi.spyOn(
			dispatch( blockEditorStore ),
			'setBlockVisibility'
		);
		render(
			<BlockEditorProvider value={ [] } useSubRegistry={ false }>
				<BlockList />
			</BlockEditorProvider>
		);

		act( () => {
			observerCallback!( [ entry( 'a', false ) ] );
			vi.advanceTimersByTime( 300 );
		} );
		act( () => {
			observerCallback!( [ entry( 'b', false ) ] );
			vi.advanceTimersByTime( 300 );
		} );

		expect( setBlockVisibility ).toHaveBeenCalledTimes( 2 );
		expect( setBlockVisibility ).toHaveBeenNthCalledWith( 1, { a: false } );
		expect( setBlockVisibility ).toHaveBeenNthCalledWith( 2, { b: false } );
	} );

	it( 'does not replay old reports over a value set with setBlockVisibility', () => {
		let registry: DataRegistry | undefined;
		function CaptureRegistry() {
			registry = useRegistry();
			return null;
		}
		render(
			<BlockEditorProvider value={ [] }>
				<CaptureRegistry />
				<BlockList />
			</BlockEditorProvider>
		);
		const isBlockVisible = ( clientId: string ) =>
			registry!.select( blockEditorStore ).isBlockVisible( clientId );

		act( () => {
			observerCallback!( [ entry( 'a', false ) ] );
			vi.advanceTimersByTime( 300 );
		} );
		expect( isBlockVisible( 'a' ) ).toBe( false );

		// Something else marks the block as visible after its last report.
		act( () => {
			registry!
				.dispatch( blockEditorStore )
				.setBlockVisibility( { a: true } );
		} );

		// A later report about another block must not replay the old one.
		act( () => {
			observerCallback!( [ entry( 'b', false ) ] );
			vi.advanceTimersByTime( 300 );
		} );
		expect( isBlockVisible( 'b' ) ).toBe( false );
		expect( isBlockVisible( 'a' ) ).toBe( true );
	} );
} );

describe( 'BlockList empty-list ghost drop target', () => {
	const TEST_BLOCK_NAME = 'test/default-paragraph';
	let previousDefaultBlockName: string | null | undefined;

	beforeEach( () => {
		previousDefaultBlockName = getDefaultBlockName();
		registerBlockType( TEST_BLOCK_NAME, {
			apiVersion: 3,
			title: 'Test Paragraph',
			edit: function TestEdit() {
				const blockProps = useBlockProps();
				return <p { ...blockProps }>Placeholder</p>;
			},
			save: () => null,
		} );
		setDefaultBlockName( TEST_BLOCK_NAME );
	} );

	afterEach( () => {
		if ( previousDefaultBlockName ) {
			setDefaultBlockName( previousDefaultBlockName );
		}
		unregisterBlockType( TEST_BLOCK_NAME );
	} );

	it( 'marks the ghost block as a drop target only while dragging over its empty list', () => {
		let registry: DataRegistry | undefined;
		function CaptureRegistry() {
			registry = useRegistry();
			return null;
		}
		const { unmount } = render(
			<BlockEditorProvider value={ [] }>
				<CaptureRegistry />
				<BlockList />
			</BlockEditorProvider>
		);

		const ghostElement = screen.getByRole( 'document', {
			name: 'Add default block',
		} );
		expect( ghostElement ).not.toHaveClass( 'is-drop-target' );

		const actions = unlock( registry!.dispatch( blockEditorStore ) );

		// Showing an insertion point without an active drag (for example,
		// hovering in the inserter) must not highlight the ghost block.
		act( () => {
			actions.showInsertionPoint( '', 0 );
		} );
		expect( ghostElement ).not.toHaveClass( 'is-drop-target' );

		act( () => {
			actions.startDragging();
			actions.showInsertionPoint( '', 0, { operation: 'insert' } );
		} );
		expect( ghostElement ).toHaveClass( 'is-drop-target' );

		act( () => {
			actions.showInsertionPoint( 'other-container', 0, {
				operation: 'insert',
			} );
		} );
		expect( ghostElement ).not.toHaveClass( 'is-drop-target' );

		act( () => {
			actions.showInsertionPoint( '', 0, { operation: 'insert' } );
		} );
		expect( ghostElement ).toHaveClass( 'is-drop-target' );

		// Leaving the drop zone hides the insertion point while dragging stays active.
		act( () => {
			actions.hideInsertionPoint();
		} );
		expect( ghostElement ).not.toHaveClass( 'is-drop-target' );

		act( () => {
			actions.stopDragging();
		} );
		expect( ghostElement ).not.toHaveClass( 'is-drop-target' );

		unmount();
	} );
} );
