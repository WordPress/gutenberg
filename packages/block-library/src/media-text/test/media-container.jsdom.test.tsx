import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { useDispatch } from '@wordpress/data';
import { createRef } from '@wordpress/element';
import MediaContainer from '../media-container';
import type { MediaContainerProps } from '../types';

let mediaPlaceholderProps: Record< string, unknown > | undefined;

vi.mock( import( '@wordpress/block-editor' ), ( () => ( {
	store: {},
	BlockControls: () => null,
	BlockIcon: () => <span />,
	MediaPlaceholder: ( props: Record< string, unknown > ) => {
		mediaPlaceholderProps = props;
		return <div />;
	},
	MediaReplaceFlow: () => null,
} ) ) as never );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useDispatch: vi.fn(),
} ) );

vi.mock( import( '@wordpress/notices' ), () => ( {
	store: {} as never,
} ) );

vi.mock( import( '@wordpress/blob' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	createBlobURL: vi.fn( () => 'blob:https://example.com/file' ),
} ) );

function dropFiles( files: File[] ) {
	(
		mediaPlaceholderProps?.onFilesPreUpload as (
			files: ArrayLike< File >
		) => void
	 )( files );
}

function renderPlaceholder(
	onSelectMedia: MediaContainerProps[ 'onSelectMedia' ],
	allowedMediaTypes = [ 'image', 'video' ]
) {
	render(
		<MediaContainer
			allowedMediaTypes={ allowedMediaTypes }
			commitWidthChange={ vi.fn() }
			isSelected
			isStackedOnMobile
			mediaAlt=""
			mediaPosition="left"
			mediaWidth={ 50 }
			onSelectMedia={ onSelectMedia }
			onWidthChange={ vi.fn() }
			enableResize
			toggleUseFeaturedImage={ vi.fn() }
			useFeaturedImage={ false }
			refMedia={ createRef() }
		/>
	);
}

describe( 'MediaContainer placeholder', () => {
	let onSelectMedia: MediaContainerProps[ 'onSelectMedia' ];

	beforeEach( () => {
		mediaPlaceholderProps = undefined;
		onSelectMedia = vi.fn();
		vi.mocked( useDispatch ).mockReturnValue( {
			createErrorNotice: vi.fn(),
			toggleSelection: vi.fn(),
		} as never );
	} );

	it.each( [ 'image/jpeg', 'video/mp4' ] )(
		'previews a dropped %s file',
		( type ) => {
			renderPlaceholder( onSelectMedia );
			dropFiles( [ new File( [ '' ], 'file', { type } ) ] );

			expect( onSelectMedia ).toHaveBeenCalledWith( {
				url: 'blob:https://example.com/file',
			} );
		}
	);

	it( 'ignores a dropped file of an unsupported type', () => {
		renderPlaceholder( onSelectMedia );
		dropFiles( [
			new File( [ '' ], 'test.pdf', { type: 'application/pdf' } ),
		] );

		expect( onSelectMedia ).not.toHaveBeenCalled();
	} );

	it( 'ignores a dropped file of a type the block does not allow', () => {
		renderPlaceholder( onSelectMedia, [ 'image' ] );
		dropFiles( [ new File( [ '' ], 'file.mp4', { type: 'video/mp4' } ) ] );

		expect( onSelectMedia ).not.toHaveBeenCalled();
	} );

	it( 'ignores more than one dropped file', () => {
		renderPlaceholder( onSelectMedia );
		dropFiles( [
			new File( [ '' ], 'one.jpg', { type: 'image/jpeg' } ),
			new File( [ '' ], 'two.jpg', { type: 'image/jpeg' } ),
		] );

		expect( onSelectMedia ).not.toHaveBeenCalled();
	} );
} );
