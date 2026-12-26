import { describe, expect, it } from 'vitest';
import reducer from '../reducer';
import {
	close,
	open,
	registerCommand,
	registerCommandLoader,
	unregisterCommandLoader,
} from '../actions';
import {
	openWithContext,
	setContext,
	setLoaderLoading,
} from '../private-actions';
import { isLoading, isScoped } from '../private-selectors';
import { getCommandLoaders, getCommands } from '../selectors';
import type { Action, State } from '../types';

const NAME = 'test/loader';
const hook = () => ( { commands: [], isLoading: true } );

function reduce( ...actions: Action[] ): State {
	return actions.reduce< State | undefined >(
		( state, action ) => reducer( state, action ),
		undefined
	) as State;
}

describe( 'isLoading', () => {
	it( 'is true while a registered loader is loading', () => {
		const state = reduce(
			registerCommandLoader( { name: NAME, hook } ),
			setLoaderLoading( NAME, true )
		);

		expect( isLoading( state ) ).toBe( true );
	} );

	it( 'ignores a loader that unregistered while loading', () => {
		const state = reduce(
			registerCommandLoader( { name: NAME, hook } ),
			setLoaderLoading( NAME, true ),
			unregisterCommandLoader( NAME )
		);

		expect( isLoading( state ) ).toBe( false );
	} );

	it( 'ignores a loading flag set after the loader unregistered', () => {
		const state = reduce(
			registerCommandLoader( { name: NAME, hook } ),
			unregisterCommandLoader( NAME ),
			setLoaderLoading( NAME, true )
		);

		expect( isLoading( state ) ).toBe( false );
	} );

	it( 'keeps the loading flag when a loader registers again', () => {
		const state = reduce(
			registerCommandLoader( { name: NAME, hook } ),
			setLoaderLoading( NAME, true ),
			unregisterCommandLoader( NAME ),
			registerCommandLoader( { name: NAME, hook } )
		);

		expect( isLoading( state ) ).toBe( true );
	} );

	it( 'drops the flag once the loader stops loading', () => {
		const state = reduce(
			registerCommandLoader( { name: NAME, hook } ),
			setLoaderLoading( NAME, true ),
			setLoaderLoading( NAME, false )
		);

		expect( isLoading( state ) ).toBe( false );
		expect( state.loaderStates ).toEqual( {} );
	} );
} );

describe( 'openWithContext', () => {
	const screenCommand = registerCommand( {
		name: 'test/screen',
		label: 'Screen',
		context: 'screen',
		callback: () => {},
	} );
	const scopedLoader = registerCommandLoader( {
		name: NAME,
		hook,
		context: 'scope',
	} );
	const names = ( items: { name: string }[] ) =>
		items.map( ( { name } ) => name );

	it( 'suggests only what is registered in the context', () => {
		const state = reduce(
			setContext( 'screen' ),
			screenCommand,
			scopedLoader,
			openWithContext( 'scope' )
		);

		expect( isScoped( state ) ).toBe( true );
		expect( names( getCommands( state, true ) ) ).toEqual( [] );
		expect( names( getCommandLoaders( state, true ) ) ).toEqual( [ NAME ] );
	} );

	it( 'falls back to the active context when nothing is registered in it', () => {
		const state = reduce(
			setContext( 'screen' ),
			screenCommand,
			openWithContext( 'scope' )
		);

		expect( isScoped( state ) ).toBe( false );
		expect( names( getCommands( state, true ) ) ).toEqual( [
			'test/screen',
		] );
	} );

	it( 'follows what is registered while the palette is open', () => {
		const unscoped = reduce(
			setContext( 'screen' ),
			screenCommand,
			openWithContext( 'scope' )
		);
		expect( names( getCommands( unscoped, true ) ) ).toHaveLength( 1 );

		const scoped = reducer( unscoped, scopedLoader );
		expect( isScoped( scoped ) ).toBe( true );
		expect( names( getCommands( scoped, true ) ) ).toEqual( [] );

		const unscopedAgain = reducer(
			scoped,
			unregisterCommandLoader( NAME )
		);
		expect( isScoped( unscopedAgain ) ).toBe( false );
		expect( names( getCommands( unscopedAgain, true ) ) ).toHaveLength( 1 );
	} );

	it( 'lasts until the palette closes', () => {
		const state = reduce(
			scopedLoader,
			openWithContext( 'scope' ),
			close(),
			open()
		);

		expect( isScoped( state ) ).toBe( false );
	} );
} );
