import { describe, expect, it } from 'vitest';
import { store as blockEditorStore } from '@wordpress/block-editor';
import type { SelectFunction } from '@wordpress/data';
import { store as editorStore } from '../../../store';
import { getSeparatelySavedAncestor } from '../utils/note-target';

type Ancestor = { name: string; attributes?: Record< string, unknown > };

function createSelect( postType: string, ancestors: Ancestor[] ) {
	return ( ( store: unknown ) => {
		if ( store === editorStore ) {
			return { getCurrentPostType: () => postType };
		}
		if ( store === blockEditorStore ) {
			return {
				getBlockParentsByBlockName: ( _id: string, name: string ) =>
					ancestors.flatMap( ( ancestor, index ) =>
						ancestor.name === name ? [ String( index ) ] : []
					),
				getBlockAttributes: ( id: string ) =>
					ancestors[ Number( id ) ].attributes ?? {},
			};
		}
		return undefined;
	} ) as unknown as SelectFunction;
}

const SAVED_MENU = { name: 'core/navigation', attributes: { ref: 12 } };

describe( 'getSeparatelySavedAncestor', () => {
	it( 'returns undefined for a block saved with the post', () => {
		const select = createSelect( 'wp_template', [
			{ name: 'core/group' },
		] );
		expect( getSeparatelySavedAncestor( select, 'a' ) ).toBeUndefined();
	} );

	it.each( [ 'wp_template', 'page' ] )(
		'finds a template part ancestor when editing a %s',
		( postType ) => {
			const select = createSelect( postType, [
				{ name: 'core/template-part' },
			] );
			expect( getSeparatelySavedAncestor( select, 'a' ) ).toBe(
				'core/template-part'
			);
		}
	);

	it.each( [ 'wp_template', 'wp_template_part' ] )(
		'finds a saved navigation menu when editing a %s',
		( postType ) => {
			const select = createSelect( postType, [ SAVED_MENU ] );
			expect( getSeparatelySavedAncestor( select, 'a' ) ).toBe(
				'core/navigation'
			);
		}
	);

	it( 'ignores a Navigation block whose items are saved inline', () => {
		const select = createSelect( 'wp_template', [
			{ name: 'core/navigation' },
		] );
		expect( getSeparatelySavedAncestor( select, 'a' ) ).toBeUndefined();
	} );

	it( 'keeps notes available in a saved menu when editing a post', () => {
		const select = createSelect( 'post', [ SAVED_MENU ] );
		expect( getSeparatelySavedAncestor( select, 'a' ) ).toBeUndefined();
	} );
} );
