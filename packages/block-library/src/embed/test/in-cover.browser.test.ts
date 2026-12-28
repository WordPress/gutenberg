import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import '../../cover/style.scss';
import '../style.scss';

const RESPONSIVE = 'wp-embed-aspect-16-9 wp-has-aspect-ratio';

function renderCover( {
	width,
	position,
	nested = false,
	style = '',
}: {
	width: number;
	position?: string;
	nested?: boolean;
	style?: string;
} ) {
	const embed = `<figure class="wp-block-embed ${ RESPONSIVE }" style="margin: 0; ${ style }"><div class="wp-block-embed__wrapper"><iframe title="Video"></iframe></div></figure>`;
	const positionClass = position
		? `has-custom-content-position is-position-${ position }`
		: '';
	document.body.innerHTML = `<div style="width: ${ width }px"><div class="wp-block-cover ${ positionClass }"><div class="wp-block-cover__inner-container">${
		nested ? `<div class="wp-block-group">${ embed }</div>` : embed
	}</div></div></div>`;

	const cover = document.querySelector( '.wp-block-cover' )!;
	const { paddingLeft, paddingRight } = window.getComputedStyle( cover );
	return {
		available:
			cover.clientWidth -
			parseFloat( paddingLeft ) -
			parseFloat( paddingRight ),
		embed: document
			.querySelector( '.wp-block-embed' )!
			.getBoundingClientRect(),
	};
}

describe( 'Embed inside a Cover', () => {
	beforeEach( () => {
		document.body.classList.add( 'wp-embed-responsive' );
	} );

	afterEach( () => {
		document.body.classList.remove( 'wp-embed-responsive' );
		document.body.innerHTML = '';
	} );

	describe.each( [
		{ name: 'a direct child', nested: false },
		{ name: 'nested in another block', nested: true },
	] )( 'as $name', ( { nested } ) => {
		test.each( [ undefined, 'top-left', 'center-right' ] )(
			'fits a Cover narrower than 320px with content position %s',
			( position ) => {
				const { available, embed } = renderCover( {
					width: 200,
					position,
					nested,
				} );
				expect( available ).toBeLessThan( 320 );
				expect( embed.width ).toBeCloseTo( available, 0 );
				expect( embed.height ).toBeCloseTo( ( available * 9 ) / 16, 0 );
			}
		);

		test.each( [ 'top-left', 'center-right' ] )(
			'keeps a 320px width in a wide Cover with content position %s',
			( position ) => {
				const { embed } = renderCover( {
					width: 700,
					position,
					nested,
				} );
				expect( embed.width ).toBeCloseTo( 320, 0 );
			}
		);

		test( 'lets a smaller minimum width set on the block win', () => {
			const { embed } = renderCover( {
				width: 700,
				position: 'top-left',
				nested,
				style: 'min-width: 200px',
			} );
			expect( embed.width ).toBeCloseTo( 200, 0 );
		} );
	} );
} );
