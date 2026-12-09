import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import DownloadableBlockIcon from '../';

const IMAGE_URL = 'https://ps.w.org/listicles/assets/icon-128x128.png';

describe( 'Downloadable Block Icon', () => {
	describe( 'icon rendering', () => {
		test( 'should render an <img> tag', () => {
			const { container } = render(
				<DownloadableBlockIcon icon={ IMAGE_URL } />
			);
			expect( container ).toMatchSnapshot();
		} );

		test( 'should render an <img> tag if icon URL has query string', () => {
			const { container } = render(
				<DownloadableBlockIcon
					icon={ IMAGE_URL + '?rev=2011672&test=234234' }
				/>
			);

			expect( container ).toMatchSnapshot();
		} );

		test( 'should render a <BlockIcon /> component', () => {
			const { container } = render(
				<DownloadableBlockIcon icon="default" />
			);

			expect( container ).toMatchSnapshot();
		} );
	} );
} );
