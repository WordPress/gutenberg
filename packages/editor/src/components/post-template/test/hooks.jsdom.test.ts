import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { createRegistry, useSelect } from '@wordpress/data';
import { usePostTemplatePanelMode } from '../hooks';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

function mockSelect( {
	isBlockTheme,
	viewable,
	templateId,
}: {
	isBlockTheme: boolean;
	viewable: boolean;
	templateId: string | null;
} ) {
	vi.mocked( useSelect ).mockImplementation( ( mapSelect ) => {
		if ( typeof mapSelect !== 'function' ) {
			throw new Error( 'Expected a selector callback' );
		}
		return mapSelect(
			vi.fn().mockReturnValue( {
				getEditorSettings: () => ( {
					__unstableIsBlockBasedTheme: isBlockTheme,
					availableTemplates: { 'my-template': 'My Template' },
					supportsTemplateMode: true,
				} ),
				getCurrentTemplateId: () => templateId,
				getCurrentPostType: () => 'some-type',
				getPostType: () => ( { viewable } ),
				canUser: () => true,
			} ),
			createRegistry()
		);
	} );
}

describe( 'usePostTemplatePanelMode', () => {
	it.each( [
		[ 'a viewable post type in a block theme', true, true, 'block-theme' ],
		// Templates, template parts and navigation menus aren't viewable. The
		// extensible site editor still sets a template ID for them.
		[ 'a non-viewable post type in a block theme', true, false, null ],
		[ 'a viewable post type in a classic theme', false, true, 'classic' ],
		[ 'a non-viewable post type in a classic theme', false, false, null ],
	] as const )(
		'returns the right mode for %s',
		( _, isBlockTheme, viewable, expected ) => {
			mockSelect( { isBlockTheme, viewable, templateId: 'tpl-1' } );
			const { result } = renderHook( () => usePostTemplatePanelMode() );
			expect( result.current ).toBe( expected );
		}
	);

	it( 'returns null in a block theme when there is no template', () => {
		mockSelect( { isBlockTheme: true, viewable: true, templateId: null } );
		const { result } = renderHook( () => usePostTemplatePanelMode() );
		expect( result.current ).toBeNull();
	} );
} );
