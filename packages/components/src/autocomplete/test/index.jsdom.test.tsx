import { describe, expect, it, vi } from 'vitest';
import {
	act,
	render,
	screen,
	renderHook,
	waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from '@wordpress/element';
import { AutocompleterUI } from '../autocompleter-ui';
import { useLastDifferentValue } from '..';
import getDefaultUseItems from '../get-default-use-items';

type FruitOption = { visual: string; name: string; id: number };

function makeRecord( text: string ) {
	return {
		text,
		formats: [],
		replacements: [],
		start: text.length,
		end: text.length,
	};
}

describe( 'useLastDifferentValue', () => {
	it( 'should return the current record on first render', () => {
		const record = makeRecord( 'Hello' );
		const { result } = renderHook(
			( { value } ) => useLastDifferentValue( value ),
			{ initialProps: { value: record } }
		);

		expect( result.current.text ).toBe( 'Hello' );
	} );

	it( 'should return the previous record when text changes', () => {
		const record1 = makeRecord( 'Hello' );
		const { result, rerender } = renderHook(
			( { value } ) => useLastDifferentValue( value ),
			{ initialProps: { value: record1 } }
		);

		const record2 = makeRecord( 'Hello/' );
		rerender( { value: record2 } );

		expect( result.current.text ).toBe( 'Hello' );
	} );

	it( 'should not update when re-rendered with a new reference but same text', () => {
		const record1 = makeRecord( 'Hello' );
		const { result, rerender } = renderHook(
			( { value } ) => useLastDifferentValue( value ),
			{ initialProps: { value: record1 } }
		);

		// User types "/"
		const record2 = makeRecord( 'Hello/' );
		rerender( { value: record2 } );
		expect( result.current.text ).toBe( 'Hello' );

		// RESET_BLOCKS creates a new record object with the same text.
		const record3 = makeRecord( 'Hello/' );
		rerender( { value: record3 } );
		expect( result.current.text ).toBe( 'Hello' );
	} );

	it( 'should survive multiple same-text re-renders', () => {
		const record1 = makeRecord( 'Hello' );
		const { result, rerender } = renderHook(
			( { value } ) => useLastDifferentValue( value ),
			{ initialProps: { value: record1 } }
		);

		// User types "/"
		const record2 = makeRecord( 'Hello/' );
		rerender( { value: record2 } );

		// Multiple syncs, each producing new references with the same text.
		for ( let i = 0; i < 5; i++ ) {
			rerender( { value: makeRecord( 'Hello/' ) } );
		}

		expect( result.current.text ).toBe( 'Hello' );
	} );

	it( 'should track consecutive text changes correctly', () => {
		const { result, rerender } = renderHook(
			( { value } ) => useLastDifferentValue( value ),
			{ initialProps: { value: makeRecord( 'A' ) } }
		);

		rerender( { value: makeRecord( 'AB' ) } );
		expect( result.current.text ).toBe( 'A' );

		rerender( { value: makeRecord( 'ABC' ) } );
		expect( result.current.text ).toBe( 'AB' );

		rerender( { value: makeRecord( 'ABCD' ) } );
		expect( result.current.text ).toBe( 'ABC' );
	} );

	it( 'should update when cursor position changes without text change', () => {
		const { result, rerender } = renderHook(
			( { value } ) => useLastDifferentValue( value ),
			{ initialProps: { value: makeRecord( 'Hello' ) } }
		);

		// User types "/"
		rerender( { value: makeRecord( 'Hello/' ) } );
		expect( result.current.text ).toBe( 'Hello' );

		// User moves cursor left (same text, different position).
		rerender( {
			value: { ...makeRecord( 'Hello/' ), start: 0, end: 0 },
		} );

		// The returned record should now match the current text,
		// so that didUserInput evaluates to false.
		expect( result.current.text ).toBe( 'Hello/' );
	} );
} );

describe( 'AutocompleterUI', () => {
	describe( 'click outside behavior', () => {
		it( 'should call reset function when a click on another element occurs', async () => {
			const user = userEvent.setup();

			const resetSpy = vi.fn();

			const autocompleter = {
				name: 'fruit',
				options: [
					{ visual: '🍎', name: 'Apple', id: 1 },
					{ visual: '🍊', name: 'Orange', id: 2 },
					{ visual: '🍇', name: 'Grapes', id: 3 },
				],
				// The prefix that triggers this completer
				triggerPrefix: '~',
				getOptionLabel: ( option: FruitOption ) => (
					<span>
						<span className="icon">{ option.visual }</span>
						{ option.name }
					</span>
				),
				// Mock useItems function to return a autocomplete item.
				useItems: ( filterValue: string ) => {
					const options = autocompleter.options;
					const keyedOptions = options.map(
						( optionData, optionIndex ) => ( {
							key: `${ autocompleter.name }-${ optionIndex }`,
							value: optionData,
							label: autocompleter.getOptionLabel( optionData ),
							keywords: [],
							isDisabled: false,
						} )
					);
					const filteredOptions = keyedOptions.filter( ( option ) =>
						option.value.name.includes( filterValue )
					);
					return [ filteredOptions ] as const;
				},
			};

			const OtherElement = <div>Other Element</div>;

			const Container = () => {
				const contentRef = useRef< HTMLElement >( null );

				return (
					<div>
						<AutocompleterUI
							autocompleter={ autocompleter }
							className="test"
							filterValue="Apple"
							instanceId={ 1 }
							listBoxId="1"
							selectedIndex={ 0 }
							onChangeOptions={ () => {} }
							onSelect={ () => {} }
							onHover={ () => {} }
							contentRef={ contentRef }
							reset={ resetSpy }
						/>
						{ OtherElement }
					</div>
				);
			};

			render( <Container /> );

			// Click on autocompleter.
			await user.click( screen.getByText( 'Apple' ) );

			expect( resetSpy ).toHaveBeenCalledTimes( 0 );

			// Click on other element out side of the tree.
			await user.click( screen.getByText( 'Other Element' ) );

			expect( resetSpy ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'focus outside behavior', () => {
		const autocompleter = {
			name: 'fruit',
			triggerPrefix: '~',
			options: [ 'Apple', 'Orange' ],
			getOptionLabel: ( option: string ) => option,
			useItems: () =>
				[
					[ 'Apple', 'Orange' ].map( ( name ) => ( {
						key: name,
						value: name,
						label: name,
						keywords: [],
						isDisabled: false,
					} ) ),
				] as const,
		};

		function renderWithContent( reset: () => void ) {
			const Container = () => {
				const contentRef = useRef< HTMLTextAreaElement >( null );
				return (
					<div>
						<textarea aria-label="Content" ref={ contentRef } />
						<AutocompleterUI
							autocompleter={ autocompleter }
							filterValue=""
							instanceId={ 1 }
							listBoxId="1"
							selectedIndex={ 0 }
							onChangeOptions={ () => {} }
							onSelect={ () => {} }
							onHover={ () => {} }
							contentRef={ contentRef }
							reset={ reset }
						/>
						<button>Next control</button>
					</div>
				);
			};
			render( <Container /> );
		}

		it( 'should call reset when focus moves out of the content', async () => {
			const user = userEvent.setup();
			const resetSpy = vi.fn();
			renderWithContent( resetSpy );
			await screen.findByText( 'Apple' );

			// Focus without a click, which the click outside check would see.
			act( () => screen.getByRole( 'textbox' ).focus() );
			await user.tab();

			expect( screen.getByText( 'Next control' ) ).toHaveFocus();
			await waitFor( () =>
				expect( resetSpy ).toHaveBeenCalledTimes( 1 )
			);
		} );

		it( 'should not call reset when focus moves into the popover', async () => {
			const user = userEvent.setup();
			const resetSpy = vi.fn();
			renderWithContent( resetSpy );

			// Focus without a click, which the click outside check would see.
			act( () => screen.getByRole( 'textbox' ).focus() );
			await user.click( await screen.findByText( 'Apple' ) );
			// Let the deferred focus check run.
			await act(
				() => new Promise( ( resolve ) => setTimeout( resolve ) )
			);

			expect( resetSpy ).not.toHaveBeenCalled();
		} );

		it( 'should not call reset when the whole window loses focus', async () => {
			const resetSpy = vi.fn();
			renderWithContent( resetSpy );
			await screen.findByText( 'Apple' );

			// Focus without a click, which the click outside check would see.
			act( () => screen.getByRole( 'textbox' ).focus() );
			const hasFocus = vi
				.spyOn( document, 'hasFocus' )
				.mockReturnValue( false );
			act( () => screen.getByRole( 'textbox' ).blur() );
			await act(
				() => new Promise( ( resolve ) => setTimeout( resolve ) )
			);
			hasFocus.mockRestore();

			expect( resetSpy ).not.toHaveBeenCalled();
		} );
	} );
} );

describe( 'getDefaultUseItems', () => {
	it.each( [ false, true ] )(
		'ignores stale query results when isDebounced is %s',
		async ( isDebounced ) => {
			let resolveFirst!: ( options: string[] ) => void;
			let resolveSecond!: ( options: string[] ) => void;
			const first = new Promise< string[] >( ( resolve ) => {
				resolveFirst = resolve;
			} );
			const second = new Promise< string[] >( ( resolve ) => {
				resolveSecond = resolve;
			} );
			const options = vi.fn( ( query: string ) =>
				query === 'A' ? first : second
			);
			const completer = {
				name: 'fruit',
				triggerPrefix: '~',
				isDebounced,
				options,
				getOptionLabel: ( option: string ) => option,
			};
			const view = renderHook(
				( { query } ) => getDefaultUseItems( completer )( query ),
				{
					initialProps: { query: 'A' },
				}
			);

			try {
				await waitFor( () =>
					expect( options ).toHaveBeenCalledWith( 'A' )
				);
				view.rerender( { query: 'Ap' } );
				await waitFor( () =>
					expect( options ).toHaveBeenCalledWith( 'Ap' )
				);
				await act( async () => resolveSecond( [ 'Apricot' ] ) );
				expect(
					view.result.current[ 0 ].map( ( option ) => option.label )
				).toEqual( [ 'Apricot' ] );

				await act( async () => resolveFirst( [ 'Apple' ] ) );
				expect(
					view.result.current[ 0 ].map( ( option ) => option.label )
				).toEqual( [ 'Apricot' ] );
			} finally {
				view.unmount();
			}
		}
	);
} );
