import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { registerBlockBindingsSource } from '@wordpress/blocks';
import MediaTextEdit from '../edit';
import type { MediaContainerProps, MediaTextEditProps } from '../types';

let mediaContainerProps: Partial< MediaContainerProps > | undefined;

vi.mock( import( '../media-container' ), () => ( {
	default: ( ( props: Partial< MediaContainerProps > ) => {
		mediaContainerProps = props;
		return null;
	} ) as never,
} ) );

vi.mock( import( '@wordpress/block-editor' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useBlockProps: Object.assign(
			vi.fn( ( props ) => props ),
			{ save: actual.useBlockProps.save }
		),
		useInnerBlocksProps: Object.assign(
			vi.fn( ( props ) => props ),
			{ save: actual.useInnerBlocksProps.save }
		),
	};
} );

vi.mock( import( '@wordpress/core-data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useEntityProp: vi.fn( () => [ undefined, vi.fn(), undefined ] ) as never,
} ) );

function renderEdit(
	attributes: Partial< MediaTextEditProps[ 'attributes' ] >
) {
	const props = {
		attributes: {
			mediaPosition: 'left',
			mediaType: 'image',
			mediaWidth: 50,
			...attributes,
		},
		context: {},
		isSelected: false,
		setAttributes: vi.fn(),
	} as unknown as MediaTextEditProps;
	render( <MediaTextEdit { ...props } /> );
}

describe( 'MediaTextEdit', () => {
	beforeAll( () => {
		registerBlockBindingsSource( {
			name: 'test/locked',
			label: 'Locked source',
			getValues: () => ( {} ),
			canUserEditValue: () => false,
		} );
	} );

	beforeEach( () => {
		mediaContainerProps = undefined;
	} );

	it( 'treats a bound media URL that is not a URL as no media', () => {
		renderEdit( {
			mediaUrl: 'meta_key',
			metadata: {
				bindings: { mediaUrl: { source: 'test/locked' } },
			},
		} );

		expect( mediaContainerProps ).toMatchObject( {
			lockUrlControls: true,
			lockUrlControlsMessage: 'Connected to Locked source',
			mediaUrl: undefined,
		} );
	} );

	it( 'keeps a media URL that is not bound', () => {
		renderEdit( { mediaUrl: 'image.jpg' } );

		expect( mediaContainerProps ).toMatchObject( {
			lockUrlControls: false,
			mediaUrl: 'image.jpg',
		} );
	} );
} );
