import { describe, expect, it } from 'vitest';
import { footer, header, symbolFilled } from '@wordpress/icons';
import { getTemplatePartIcon } from '../get-template-part-icon';

describe( 'getTemplatePartIcon', () => {
	it( 'returns the icon of the area and warns that it is deprecated', () => {
		expect( getTemplatePartIcon( 'header' ) ).toBe( header );
		expect( console ).toHaveWarnedWith(
			'wp.editor.getTemplatePartIcon is deprecated since version 7.2. Please use icons from `@wordpress/icons` instead.'
		);
		expect( getTemplatePartIcon( 'footer' ) ).toBe( footer );
		expect( getTemplatePartIcon( 'unknown' ) ).toBe( symbolFilled );
	} );
} );
