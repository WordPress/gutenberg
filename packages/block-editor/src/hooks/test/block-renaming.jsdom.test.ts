import { describe, expect, it } from 'vitest';
import type { BlockType } from '@wordpress/blocks';
import { addLabelCallback } from '../block-renaming';

describe( 'addLabelCallback', () => {
	it( 'does not override an existing `label` callback', () => {
		const customLabel = () => 'Custom';
		const settings = {
			supports: { renaming: true },
			label: customLabel,
		} as unknown as BlockType;

		const result = addLabelCallback( settings );

		expect( result.label ).toBe( customLabel );
	} );

	it( 'does not override an existing deprecated `__experimentalLabel` callback', () => {
		const customLabel = () => 'Custom';
		const settings = {
			supports: { renaming: true },
			__experimentalLabel: customLabel,
		} as unknown as BlockType;

		const result = addLabelCallback( settings );

		expect( console ).toHaveWarnedWith(
			'__experimentalLabel block type property is deprecated since version 7.3 and will be removed in version 7.5. Please use label instead. Note: Update your block registration to use the stable `label` property.'
		);
		expect( result ).toBe( settings );
		expect( result.label ).toBeUndefined();
	} );

	it( 'adds a `label` callback for blocks that support renaming', () => {
		const settings = {
			supports: { renaming: true },
		} as unknown as BlockType;

		const result = addLabelCallback( settings );

		expect( typeof result.label ).toBe( 'function' );
		expect(
			result.label!(
				{ metadata: { name: 'My Block' } },
				{ context: 'list-view' }
			)
		).toBe( 'My Block' );
		expect(
			result.label!(
				{ metadata: { name: 'My Block' } },
				{ context: 'visual' }
			)
		).toBeUndefined();
	} );

	it( 'does not add a `label` callback when renaming is not supported', () => {
		const settings = {
			supports: { renaming: false },
		} as unknown as BlockType;

		const result = addLabelCallback( settings );

		expect( result.label ).toBeUndefined();
	} );
} );
