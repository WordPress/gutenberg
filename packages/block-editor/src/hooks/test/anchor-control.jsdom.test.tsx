import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import anchor from '../anchor';

vi.mock( import( '../../components' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	InspectorControls: ( ( { children }: { children: ReactNode } ) =>
		children ) as never,
} ) );

vi.mock( import( '../../components/block-editing-mode' ), () => ( {
	useBlockEditingMode: () => 'default',
} ) );

const AnchorControl = anchor.edit;

const clearAnchor = ( name: string ) => {
	const setAttributes = vi.fn();
	render(
		<AnchorControl
			name={ name }
			anchor="hello-world"
			setAttributes={ setAttributes }
		/>
	);
	fireEvent.change( screen.getByLabelText( 'HTML anchor' ), {
		target: { value: '' },
	} );
	return setAttributes;
};

describe( 'anchor control', () => {
	it( 'should store a cleared anchor as undefined', () => {
		expect( clearAnchor( 'core/test-block' ) ).toHaveBeenCalledWith( {
			anchor: undefined,
		} );
	} );

	it( 'should store a cleared Heading anchor as an empty string', () => {
		expect( clearAnchor( 'core/heading' ) ).toHaveBeenCalledWith( {
			anchor: '',
		} );
	} );
} );
