import { describe, expect, it, vi } from 'vitest';
import transforms from '../transforms';

vi.mock( import( '@wordpress/blocks' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	// Return plain objects so the transforms can be tested without
	// registering the blocks.
	createBlock: vi.fn(
		( name: string, attributes: Record< string, unknown > = {} ) => ( {
			name,
			attributes,
		} )
	) as unknown as typeof import( '@wordpress/blocks' ).createBlock,
} ) );

type Transform = {
	type: string;
	blocks?: string[];
	transform: ( attributes: Record< string, unknown > ) => {
		name: string;
		attributes: Record< string, unknown >;
	};
};

const fromPostAuthor = (
	transforms as unknown as Record< string, Transform[] >
 ).from.find(
	( { type, blocks } ) =>
		type === 'block' && blocks?.includes( 'core/post-author' )
)!;

describe( 'Post Author Name transforms', () => {
	it( 'keeps the author archive link when transforming from Post Author', () => {
		const block = fromPostAuthor.transform( {
			isLink: true,
			linkTarget: '_blank',
			textAlign: 'center',
		} );

		expect( block.name ).toBe( 'core/post-author-name' );
		expect( block.attributes ).toMatchObject( {
			isLink: true,
			linkTarget: '_blank',
			style: { typography: { textAlign: 'center' } },
		} );
	} );

	it( 'keeps an unlinked author unlinked', () => {
		const block = fromPostAuthor.transform( {
			isLink: false,
			linkTarget: '_self',
		} );

		expect( block.attributes ).toMatchObject( {
			isLink: false,
			linkTarget: '_self',
		} );
	} );
} );
