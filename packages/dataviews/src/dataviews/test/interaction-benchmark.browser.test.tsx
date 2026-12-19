// Local interaction benchmark for DataViews and DataForm. It is not part of
// the regular test run: it only executes when VITE_DATAVIEWS_BENCHMARK is set.
//
//   VITE_DATAVIEWS_BENCHMARK=1 npm run test:unit -- packages/dataviews/src/dataviews/test/interaction-benchmark.browser.test.tsx
//
// Add `NODE_ENV=production` in front and `--mode production` at the end to
// measure against production React. `VITE_PROBE_ROWS` sets the row count
// (default 100). Results are written to test/unit/dataviews-benchmark-*.json.
import { render } from 'vitest-browser-react';
import { userEvent, page, cdp, commands } from 'vitest/browser';
import { describe, expect, it, beforeAll } from 'vitest';
import { useMemo, useState } from '@wordpress/element';
import '@wordpress/theme/design-tokens.css';
import '@wordpress/components/src/style.scss';
import '../../style.scss';
import DataViews from '../index';
import DataForm from '../../dataform';
import {
	data as fixtureData,
	fields as fixtureFields,
	actions as fixtureActions,
} from '../stories/fixtures';
import type { SpaceObject } from '../stories/fixtures';
import type { Action, Field, View, Form } from '../../types';

const N = Number( ( import.meta as any ).env?.VITE_PROBE_ROWS ?? 100 );

const counters = { titleRenders: 0, isEligibleCalls: 0, getValueCalls: 0 };
let eventTimings: { name: string; duration: number }[] = [];
const results: Record< string, unknown >[] = [];

const r1 = ( n: number ) => Math.round( n * 10 ) / 10;

// The CDP session is untyped here: only two `Performance` methods are used.
let session: any;
async function cdpMetrics() {
	const { metrics } = ( await session.send(
		'Performance.getMetrics'
	) ) as any;
	const pick = ( name: string ) =>
		metrics.find( ( m: any ) => m.name === name )?.value ?? 0;
	return {
		script: pick( 'ScriptDuration' ) * 1000,
		style: pick( 'RecalcStyleDuration' ) * 1000,
		layout: pick( 'LayoutDuration' ) * 1000,
		task: pick( 'TaskDuration' ) * 1000,
		styleCount: pick( 'RecalcStyleCount' ),
		layoutCount: pick( 'LayoutCount' ),
	};
}

const frame = () =>
	new Promise( ( r ) => requestAnimationFrame( () => r( null ) ) );
const settle = async ( n = 3 ) => {
	for ( let i = 0; i < n; i++ ) {
		await frame();
	}
	await new Promise( ( r ) => setTimeout( r, 40 ) );
};

async function measure(
	scenario: string,
	fn: () => Promise< void >,
	extra: Record< string, unknown > = {}
) {
	await settle();
	counters.titleRenders = 0;
	counters.isEligibleCalls = 0;
	counters.getValueCalls = 0;
	eventTimings = [];
	const before = await cdpMetrics();
	await fn();
	await settle();
	const after = await cdpMetrics();
	const row = {
		scenario,
		rowRenders: counters.titleRenders,
		isEligibleCalls: counters.isEligibleCalls,
		getValueCalls: counters.getValueCalls,
		scriptMs: r1( after.script - before.script ),
		styleMs: r1( after.style - before.style ),
		layoutMs: r1( after.layout - before.layout ),
		styleRecalcs: after.styleCount - before.styleCount,
		layouts: after.layoutCount - before.layoutCount,
		slowEvents: eventTimings
			.filter( ( e ) => e.duration >= 16 )
			.map( ( e ) => `${ e.name }:${ Math.round( e.duration ) }` )
			.join( ' ' ),
		...extra,
	};
	results.push( row );
}

const median = ( values: number[] ) => {
	const sorted = [ ...values ].sort( ( a, b ) => a - b );
	return sorted.length ? sorted[ Math.floor( sorted.length / 2 ) ] : 0;
};

async function measureRepeated(
	scenario: string,
	times: number,
	fn: ( i: number ) => Promise< void >,
	prepare?: ( i: number ) => Promise< void >
) {
	const samples: any[] = [];
	for ( let i = 0; i < times; i++ ) {
		if ( prepare ) {
			await prepare( i );
		}
		await settle();
		counters.titleRenders = 0;
		counters.isEligibleCalls = 0;
		counters.getValueCalls = 0;
		eventTimings = [];
		const before = await cdpMetrics();
		await fn( i );
		await settle();
		const after = await cdpMetrics();
		samples.push( {
			rowRenders: counters.titleRenders,
			isEligibleCalls: counters.isEligibleCalls,
			getValueCalls: counters.getValueCalls,
			scriptMs: after.script - before.script,
			styleMs: after.style - before.style,
			layoutMs: after.layout - before.layout,
			eventMs: Math.max( 0, ...eventTimings.map( ( e ) => e.duration ) ),
		} );
	}
	const med = ( key: string ) =>
		r1( median( samples.map( ( x ) => x[ key ] ) ) );
	results.push( {
		scenario: `${ scenario } [median of ${ times }]`,
		rowRenders: med( 'rowRenders' ),
		isEligibleCalls: med( 'isEligibleCalls' ),
		getValueCalls: med( 'getValueCalls' ),
		scriptMs: med( 'scriptMs' ),
		styleMs: med( 'styleMs' ),
		layoutMs: med( 'layoutMs' ),
		eventMs: med( 'eventMs' ),
		eventMsMax: r1( Math.max( ...samples.map( ( x ) => x.eventMs ) ) ),
	} );
}

const bigData: SpaceObject[] = Array.from( { length: N }, ( _, i ) => ( {
	...fixtureData[ i % fixtureData.length ],
	id: i + 1,
	image: '',
} ) );

const fields: Field< SpaceObject >[] = fixtureFields.map( ( field ) => {
	if ( field.id === 'image' ) {
		return {
			...field,
			render: () => (
				<span
					style={ {
						display: 'block',
						width: '100%',
						height: '100%',
						minHeight: 32,
						background: '#ccd',
					} }
				/>
			),
		};
	}
	if ( field.id === 'title' ) {
		return {
			...field,
			render: ( { item } ) => {
				counters.titleRenders++;
				return <span>{ item.name.title }</span>;
			},
		};
	}
	return field;
} );

const actions: Action< SpaceObject >[] = fixtureActions.map( ( action ) => ( {
	...action,
	callback: () => {},
	isEligible: () => {
		counters.isEligibleCalls++;
		return true;
	},
} ) ) as Action< SpaceObject >[];

const getItemId = ( item: SpaceObject ) => item.id.toString();

function Harness( {
	initialView,
	totalItems = N,
}: {
	initialView: View;
	totalItems?: number;
} ) {
	const [ view, setView ] = useState< View >( initialView );
	const [ selection, setSelection ] = useState< string[] >( [] );
	const [ , setTick ] = useState( 0 );
	const paginationInfo = useMemo(
		() => ( { totalItems, totalPages: 1 } ),
		[ totalItems ]
	);
	return (
		<>
			<button
				data-testid="unrelated"
				onClick={ () => setTick( ( t ) => t + 1 ) }
			>
				unrelated parent state
			</button>
			<div
				data-testid="frame"
				style={ {
					height: 700,
					width: 1200,
					display: 'flex',
					flexDirection: 'column',
				} }
			>
				<DataViews< SpaceObject >
					view={ view }
					onChangeView={ setView }
					fields={ fields }
					data={ bigData }
					actions={ actions }
					getItemId={ getItemId }
					paginationInfo={ paginationInfo }
					selection={ selection }
					onChangeSelection={ setSelection }
					defaultLayouts={ { table: {}, grid: {}, list: {} } }
				/>
			</div>
		</>
	);
}

const baseView = {
	search: '',
	page: 1,
	perPage: N,
	filters: [],
	titleField: 'title',
	mediaField: 'image',
	descriptionField: 'description',
	fields: [ 'date', 'type', 'satellites', 'email', 'categories', 'author' ],
};

async function scrollSteps( el: HTMLElement, steps: number, delta: number ) {
	const frames: number[] = [];
	let last = performance.now();
	for ( let i = 0; i < steps; i++ ) {
		el.scrollTop += delta;
		await frame();
		const now = performance.now();
		frames.push( now - last );
		last = now;
	}
	return {
		worstFrameMs: r1( Math.max( ...frames ) ),
		framesOver20ms: frames.filter( ( f ) => f > 20 ).length,
	};
}

const MODE = ( import.meta as any ).env?.MODE === 'production' ? 'prod' : 'dev';
const LABEL = ( import.meta as any ).env?.VITE_BENCHMARK_LABEL ?? 'run';
const ENABLED = !! ( import.meta as any ).env?.VITE_DATAVIEWS_BENCHMARK;
describe.skipIf( ! ENABLED )(
	`interaction benchmark (${ N } rows, ${ MODE })`,
	() => {
		beforeAll( async () => {
			await page.viewport( 1440, 900 );
			session = cdp();
			await session.send( 'Performance.enable' );
			new PerformanceObserver( ( list ) => {
				for ( const entry of list.getEntries() ) {
					eventTimings.push( {
						name: entry.name,
						duration: entry.duration,
					} );
				}
			} ).observe( { type: 'event', durationThreshold: 16 } as any );
		} );

		it( 'table', async () => {
			const resultsBefore = results.length;
			let container!: HTMLElement;
			await measure( 'table: mount', async () => {
				( { container } = await render(
					<Harness
						initialView={
							{ ...baseView, type: 'table', layout: {} } as View
						}
					/>
				) );
			} );
			results[ results.length - 1 ].domNodes =
				container.querySelectorAll( '*' ).length;

			const layout = container.querySelector< HTMLDivElement >(
				'.dataviews-layout__container'
			)!;
			const rows = Array.from(
				container.querySelectorAll< HTMLElement >( 'tbody tr' )
			);

			// Settle the scroll-state flags first so they don't pollute the rest.
			layout.scrollTop = 30;
			layout.scrollLeft = 30;
			await settle();
			layout.scrollTop = 0;
			layout.scrollLeft = 0;
			await settle();

			const unrelated = container.querySelector< HTMLElement >(
				'[data-testid="unrelated"]'
			)!;
			await measureRepeated(
				'table: unrelated parent re-render',
				9,
				async () => {
					unrelated.click();
				}
			);

			const checkboxes = container.querySelectorAll< HTMLElement >(
				'tbody [role="checkbox"], tbody input[type="checkbox"]'
			);
			await measureRepeated(
				'table: toggle 1 row checkbox',
				9,
				async ( i ) => {
					checkboxes[ i % 5 ].click();
				}
			);

			await measure(
				'table: hover sweep over 5 rows (no scrolling)',
				async () => {
					for ( let i = 0; i < 5; i++ ) {
						await userEvent.hover(
							rows[ i ].querySelector( 'td' )!
						);
						await frame();
					}
				}
			);

			await measureRepeated(
				'table: scroll-state flip (leave / return to top)',
				8,
				async ( i ) => {
					layout.scrollTop = i % 2 === 0 ? 40 : 0;
					await frame();
				}
			);
			let scrollInfo = {};
			await measure( 'table: scroll 30 frames x 60px', async () => {
				scrollInfo = await scrollSteps( layout, 30, 60 );
			} );
			Object.assign( results[ results.length - 1 ], scrollInfo );
			expect( results.length ).toBeGreaterThan( resultsBefore );
		} );

		it( 'list', async () => {
			const resultsBefore = results.length;
			let container!: HTMLElement;
			await measure( 'list: mount', async () => {
				( { container } = await render(
					<Harness
						initialView={
							{ ...baseView, type: 'list', layout: {} } as View
						}
					/>
				) );
			} );
			results[ results.length - 1 ].domNodes =
				container.querySelectorAll( '*' ).length;
			const rows = Array.from(
				container.querySelectorAll< HTMLElement >(
					'.dataviews-view-list > [role="row"]'
				)
			);
			await measure( 'list: hover sweep over 10 rows', async () => {
				for ( let i = 0; i < 10; i++ ) {
					await userEvent.hover( rows[ i ] );
					await frame();
				}
			} );
			await measureRepeated( 'list: select a row', 7, async ( i ) => {
				rows[ i % 6 ]
					.querySelector< HTMLElement >(
						'.dataviews-view-list__item'
					)!
					.click();
			} );
			const layout = container.querySelector< HTMLDivElement >(
				'.dataviews-layout__container'
			)!;
			let scrollInfo = {};
			await measure( 'list: scroll 30 frames x 60px', async () => {
				scrollInfo = await scrollSteps( layout, 30, 60 );
			} );
			Object.assign( results[ results.length - 1 ], scrollInfo );
			expect( results.length ).toBeGreaterThan( resultsBefore );
		} );

		it( 'grid', async () => {
			const resultsBefore = results.length;
			let container!: HTMLElement;
			await measure( 'grid: mount', async () => {
				( { container } = await render(
					<Harness
						initialView={
							{ ...baseView, type: 'grid', layout: {} } as View
						}
					/>
				) );
			} );
			results[ results.length - 1 ].domNodes =
				container.querySelectorAll( '*' ).length;

			const cards = Array.from(
				container.querySelectorAll< HTMLElement >(
					'.dataviews-view-grid__card'
				)
			);
			await measure( 'grid: hover sweep over 8 cards', async () => {
				for ( let i = 0; i < 8; i++ ) {
					await userEvent.hover( cards[ i ] );
					await frame();
				}
			} );
			const checkboxes = container.querySelectorAll< HTMLElement >(
				'.dataviews-view-grid__card [role="checkbox"], .dataviews-view-grid__card input[type="checkbox"]'
			);
			await measureRepeated(
				'grid: toggle 1 card checkbox',
				9,
				async ( i ) => {
					checkboxes[ i % 4 ].click();
				}
			);

			const frameEl = container.querySelector< HTMLElement >(
				'[data-testid="frame"]'
			)!;
			await measureRepeated(
				'grid: container resized by 2px (same column count)',
				9,
				async ( i ) => {
					frameEl.style.width = `${ 1198 - i * 2 }px`;
					await frame();
				}
			);
			const layout = container.querySelector< HTMLDivElement >(
				'.dataviews-layout__container'
			)!;
			let scrollInfo = {};
			await measure( 'grid: scroll 30 frames x 60px', async () => {
				scrollInfo = await scrollSteps( layout, 30, 60 );
			} );
			Object.assign( results[ results.length - 1 ], scrollInfo );
			expect( results.length ).toBeGreaterThan( resultsBefore );
		} );

		it( 'infinite scroll grid', async () => {
			const resultsBefore = results.length;
			let container!: HTMLElement;
			await measure( 'infinite grid: mount', async () => {
				( { container } = await render(
					<Harness
						totalItems={ N }
						initialView={
							{
								...baseView,
								type: 'grid',
								layout: {},
								page: undefined,
								startPosition: 1,
								infiniteScrollEnabled: true,
							} as View
						}
					/>
				) );
			} );
			const layout = container.querySelector< HTMLDivElement >(
				'.dataviews-layout__container'
			)!;
			let scrollInfo = {};
			await measure(
				'infinite grid: scroll 30 frames x 60px',
				async () => {
					scrollInfo = await scrollSteps( layout, 30, 60 );
				}
			);
			Object.assign( results[ results.length - 1 ], scrollInfo );
			expect( results.length ).toBeGreaterThan( resultsBefore );
		} );

		it( 'dataform', async () => {
			const resultsBefore = results.length;
			type Item = Record< string, any >;
			const make = ( kind: string, i: number ): Field< Item > => {
				const id = `${ kind }${ i }`;
				const getValue = ( { item }: { item: Item } ) => {
					counters.getValueCalls++;
					return item[ id ];
				};
				const base = { id, label: `${ kind } ${ i }`, getValue };
				switch ( kind ) {
					case 'select':
						return {
							...base,
							type: 'text',
							elements: Array.from( { length: 8 }, ( _, n ) => ( {
								value: `v${ n }`,
								label: `Option ${ n }`,
							} ) ),
						};
					case 'array':
						return {
							...base,
							type: 'array',
							elements: Array.from( { length: 8 }, ( _, n ) => ( {
								value: `v${ n }`,
								label: `Option ${ n }`,
							} ) ),
						};
					default:
						return { ...base, type: kind as any };
				}
			};
			const simpleFields: Field< Item >[] = Array.from(
				{ length: 30 },
				( _, i ) => make( 'text', i )
			);
			const kinds = [
				'text',
				'integer',
				'email',
				'date',
				'datetime',
				'select',
				'boolean',
				'array',
			];
			const mixedFields: Field< Item >[] = Array.from(
				{ length: 32 },
				( _, i ) => make( kinds[ i % kinds.length ], i )
			);
			const initialFor = ( list: Field< Item >[] ) =>
				Object.fromEntries(
					list.map( ( f ) => {
						if ( f.type === 'date' ) {
							return [ f.id, '2026-01-01' ];
						}
						if ( f.type === 'datetime' ) {
							return [ f.id, '2026-01-01T10:00:00' ];
						}
						if ( f.type === 'integer' ) {
							return [ f.id, 3 ];
						}
						if ( f.type === 'boolean' ) {
							return [ f.id, true ];
						}
						if ( f.type === 'array' ) {
							return [ f.id, [ 'v1' ] ];
						}
						if ( f.elements ) {
							return [ f.id, 'v1' ];
						}
						return [ f.id, 'value' ];
					} )
				);

			function FormHarness( {
				list,
				layout,
			}: {
				list: Field< Item >[];
				layout: 'regular' | 'panel' | 'card';
			} ) {
				const [ data, setData ] = useState( () => initialFor( list ) );
				const form: Form = useMemo( () => {
					if ( layout === 'card' ) {
						return {
							layout: { type: 'card' },
							fields: [ 0, 1, 2 ].map( ( g ) => ( {
								id: `group${ g }`,
								label: `Group ${ g }`,
								children: list
									.slice( g * 10, g * 10 + 10 )
									.map( ( f ) => f.id ),
							} ) ),
						} as Form;
					}
					return {
						layout: { type: layout },
						fields: list.map( ( f ) => f.id ),
					} as Form;
				}, [ layout, list ] );
				return (
					<>
						<div style={ { width: 420 } }>
							<DataForm< Item >
								data={ data }
								fields={ list }
								form={ form }
								onChange={ ( edits ) =>
									setData( ( prev: Item ) => ( {
										...prev,
										...edits,
									} ) )
								}
							/>
						</div>
					</>
				);
			}

			const variants: [
				string,
				Field< Item >[],
				'regular' | 'panel' | 'card',
			][] = [
				[ '30 text fields, regular', simpleFields, 'regular' ],
				[ '30 text fields, card (3 groups)', simpleFields, 'card' ],
				[ '32 mixed fields, regular', mixedFields, 'regular' ],
				[ '32 mixed fields, panel', mixedFields, 'panel' ],
			];
			for ( const [ label, list, layout ] of variants ) {
				let container!: HTMLElement;
				let unmount!: () => any;
				await measure( `dataform ${ label }: mount`, async () => {
					( { container, unmount } = await render(
						<FormHarness list={ list } layout={ layout } />
					) );
				} );
				results[ results.length - 1 ].domNodes =
					container.querySelectorAll( '*' ).length;

				if ( layout === 'panel' ) {
					const trigger = container.querySelector< HTMLElement >(
						'.dataforms-layouts-panel__field-trigger-icon'
					)!;
					await measure(
						`dataform ${ label }: open first field`,
						async () => {
							await userEvent.click( trigger );
						}
					);
				}
				const input =
					layout === 'panel'
						? document.querySelector< HTMLInputElement >(
								'.dataforms-layouts-panel__field-dropdown input'
							)
						: container.querySelector< HTMLInputElement >(
								'input'
							);
				if ( input ) {
					await userEvent.click( input );
					await measureRepeated(
						`dataform ${ label }: type 1 character`,
						10,
						async ( i ) => {
							await userEvent.keyboard( 'abcdefghij'[ i ] );
						}
					);
				}
				await unmount();
			}
			expect( results.length ).toBeGreaterThan( resultsBefore );
		} );

		it( 'report', async () => {
			await commands.writeFile(
				`./dataviews-benchmark-${ LABEL }-${ N }-${ MODE }.json`,
				JSON.stringify( results, null, 1 )
			);
			expect( results.length ).toBeGreaterThan( 0 );
		} );
	}
);
