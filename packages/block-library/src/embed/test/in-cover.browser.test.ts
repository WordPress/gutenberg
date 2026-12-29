import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import '../../cover/style.scss';
import '../style.scss';

const RESPONSIVE = 'wp-embed-aspect-16-9 wp-has-aspect-ratio';

function getEmbed( { style = '' } = {} ) {
	return `<figure class="wp-block-embed ${ RESPONSIVE }" style="margin: 0; ${ style }"><div class="wp-block-embed__wrapper"><iframe title="Video"></iframe></div></figure>`;
}

function getCover( { position = 'center', content = '' } ) {
	const positionClass =
		position === 'center'
			? ''
			: `has-custom-content-position is-position-${ position }`;
	return `<div class="wp-block-cover ${ positionClass }"><div class="wp-block-cover__inner-container">${ content }</div></div>`;
}

function renderCover( {
	width = 700,
	position,
	nested = false,
	content = getEmbed(),
}: {
	width?: number;
	position?: string;
	nested?: boolean;
	content?: string;
} = {} ) {
	document.body.innerHTML = `<div style="width: ${ width }px">${ getCover( {
		position,
		content: nested
			? `<div class="wp-block-group">${ content }</div>`
			: content,
	} ) }</div>`;

	const cover = document.querySelector( '.wp-block-cover' )!;
	const { paddingLeft, paddingRight } = window.getComputedStyle( cover );
	const embeds = [ ...document.querySelectorAll( '.wp-block-embed' ) ].map(
		( element ) => element.getBoundingClientRect()
	);
	return {
		available:
			cover.clientWidth -
			parseFloat( paddingLeft ) -
			parseFloat( paddingRight ),
		embed: embeds[ 0 ],
		embeds,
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
				const { embed } = renderCover( { position, nested } );
				expect( embed.width ).toBeCloseTo( 320, 0 );
			}
		);

		test( 'lets a smaller minimum width set on the block win', () => {
			const { embed } = renderCover( {
				position: 'top-left',
				nested,
				content: getEmbed( { style: 'min-width: 200px' } ),
			} );
			expect( embed.width ).toBeCloseTo( 200, 0 );
		} );
	} );

	test( 'keeps a 320px width for each of two embeds side by side', () => {
		const { embeds } = renderCover( {
			position: 'top-left',
			content: `<div style="display: flex"><div>${ getEmbed() }</div><div>${ getEmbed() }</div></div>`,
		} );
		expect( embeds.map( ( { width } ) => width ) ).toEqual( [ 320, 320 ] );
	} );

	test.each( [ 'flex-start', 'stretch' ] )(
		'fits a narrow Cover from a vertical Stack aligned to %s',
		( alignment ) => {
			const { available, embed } = renderCover( {
				width: 200,
				content: `<div class="wp-block-group is-layout-flex" style="display: flex; flex-flow: column wrap; align-items: ${ alignment }">${ getEmbed() }</div>`,
			} );
			expect( embed.width ).toBeCloseTo( available, 0 );
		}
	);
} );
