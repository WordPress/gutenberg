import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MediaEditorCropPanel from '..';
import type { MediaEditorCropPanelProps } from '..';
import { MediaEditorStateProvider } from '../../../state';
import { useCropToContent } from '../../media-editor/use-crop-to-content';

vi.mock( import( '../../media-editor/use-crop-to-content' ), () => ( {
	useCropToContent: vi.fn( () => ( {
		hasContent: false,
		canCropToContent: false,
		cropToContent: () => {},
	} ) ),
} ) );

globalThis.wpVitest.mockMatchMedia();

function setupCropPanel(
	overrides: Partial< MediaEditorCropPanelProps > = {}
) {
	const props: MediaEditorCropPanelProps = {
		aspectRatioValue: '1',
		onAspectRatioChange: vi.fn(),
		aspectRatioOptions: [
			{ label: 'Free', value: 0 },
			{ label: 'Original', value: -1 },
			{ label: 'Square', value: 1 },
		],
		...overrides,
	};

	render(
		<MediaEditorStateProvider>
			<MediaEditorCropPanel { ...props } />
		</MediaEditorStateProvider>
	);

	return props;
}

describe( 'MediaEditorCropPanel', () => {
	it( 'passes selected aspect ratio changes to the caller', async () => {
		const user = userEvent.setup();
		const controls = setupCropPanel( {
			aspectRatioValue: '1',
		} );

		await user.click(
			screen.getByRole( 'combobox', { name: 'Aspect ratio' } )
		);
		await user.click(
			await screen.findByRole( 'option', { name: 'Free' } )
		);

		expect( controls.onAspectRatioChange ).toHaveBeenCalledExactlyOnceWith(
			'0'
		);
	} );

	it( 'renders rotate, flip and zoom controls', () => {
		setupCropPanel();

		expect( screen.getByText( 'Rotate' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Flip' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Zoom' ) ).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Rotate 90° clockwise' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Zoom in' } )
		).toBeInTheDocument();
	} );

	it( 'renders the image controls above the aspect-ratio selector', () => {
		setupCropPanel();

		const rotate = screen.getByText( 'Rotate' );
		const aspectRatio = screen.getByLabelText( 'Aspect ratio' );

		expect( rotate.compareDocumentPosition( aspectRatio ) ).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		);
	} );

	describe( 'Trim transparent edges', () => {
		function mockCropToContent(
			canCropToContent: boolean,
			hasContent = true
		) {
			const cropToContent = vi.fn();
			vi.mocked( useCropToContent ).mockReturnValue( {
				hasContent,
				canCropToContent,
				cropToContent,
			} );
			return cropToContent;
		}

		it( 'sits below the aspect-ratio selector', () => {
			mockCropToContent( true );
			setupCropPanel();

			const aspectRatio = screen.getByLabelText( 'Aspect ratio' );
			const button = screen.getByRole( 'button', {
				name: 'Trim transparent edges',
			} );

			expect( aspectRatio.compareDocumentPosition( button ) ).toBe(
				Node.DOCUMENT_POSITION_FOLLOWING
			);
		} );

		it( 'is hidden when the image has no transparent border', () => {
			mockCropToContent( false, false );
			setupCropPanel();

			expect(
				screen.queryByRole( 'button', {
					name: 'Trim transparent edges',
				} )
			).not.toBeInTheDocument();
		} );

		it( 'crops to the content on click', () => {
			const cropToContent = mockCropToContent( true );
			setupCropPanel();

			fireEvent.click(
				screen.getByRole( 'button', { name: 'Trim transparent edges' } )
			);

			expect( cropToContent ).toHaveBeenCalledTimes( 1 );
		} );

		it.each( [
			[ 'there is no empty space to remove', false, false ],
			[ 'the edit is saving', true, true ],
		] )( 'is disabled when %s', ( _, canCropToContent, disabled ) => {
			const cropToContent = mockCropToContent( canCropToContent );
			setupCropPanel( { disabled } );

			const button = screen.getByRole( 'button', {
				name: 'Trim transparent edges',
			} );
			expect( button ).toHaveAttribute( 'aria-disabled', 'true' );
			fireEvent.click( button );
			expect( cropToContent ).not.toHaveBeenCalled();
		} );
	} );
} );
