/* eslint-disable vitest/expect-expect -- Type-only assertions, checked by `npm run typecheck`. */
import { describe, expectTypeOf, it } from 'vitest';
import type { useAnchor } from '../use-anchor';
import type { FormatType } from '../../types';

type UseAnchorSettings = NonNullable<
	Parameters< typeof useAnchor >[ 0 ][ 'settings' ]
>;

describe( 'useAnchor', () => {
	it( 'accepts settings with only the properties it reads', () => {
		expectTypeOf( {
			tagName: 'a',
			className: null,
			isActive: true,
		} ).toExtend< UseAnchorSettings >();
		expectTypeOf( { tagName: 'mark' } ).toExtend< UseAnchorSettings >();
	} );

	it( 'accepts a full format type', () => {
		expectTypeOf< FormatType >().toExtend< UseAnchorSettings >();
		expectTypeOf<
			FormatType & { isActive: boolean }
		>().toExtend< UseAnchorSettings >();
	} );

	it( 'rejects settings without a tag name', () => {
		expectTypeOf( {
			className: 'has-inline-color',
		} ).not.toExtend< UseAnchorSettings >();
	} );
} );
/* eslint-enable vitest/expect-expect */
