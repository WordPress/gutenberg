import { expect, onTestFinished, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { screen, waitFor } from '@testing-library/react';
import '../style.scss';

const poster =
	'data:image/svg+xml,' +
	encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"/>'
	);

test( 'fits a video with a poster in the screen only in fullscreen', async () => {
	await render(
		<figure className="wp-block-video">
			<video controls poster={ poster } data-testid="video" />
		</figure>
	);
	const video = screen.getByTestId( 'video' );
	// Browsers only enter fullscreen after a user gesture.
	video.addEventListener( 'click', () => video.requestFullscreen() );
	expect( video ).toHaveStyle( { objectFit: 'cover' } );

	await userEvent.click( video );
	await waitFor( () =>
		expect( video.matches( ':fullscreen' ) ).toBe( true )
	);
	onTestFinished( () => document.exitFullscreen() );
	expect( video ).toHaveStyle( { objectFit: 'contain' } );
} );
