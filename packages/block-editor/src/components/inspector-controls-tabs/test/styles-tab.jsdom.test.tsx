import {
	describe,
	expect,
	it,
	vi,
	beforeAll,
	afterAll,
	beforeEach,
} from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from '@wordpress/element';
import {
	SlotFillProvider,
	__experimentalToolsPanel as ToolsPanel,
} from '@wordpress/components';
import InspectorControls from '../../inspector-controls';
import { useElementDrilldown } from '../../block-inspector/use-element-drilldown';
import {
	BlockEditContextProvider,
	mayDisplayControlsKey,
} from '../../block-edit/context';
import StylesTab from '../styles-tab';
import { ElementScreen } from '../element-screen';
import { BlockElementsPanel, ElementsEdit } from '../../../hooks/elements';
import { BlockStyleStateProvider } from '../../../hooks/block-style-state';
import BlockCard from '../../block-card';

const originalResizeObserver = global.ResizeObserver;
const originalScrollTo = window.HTMLElement.prototype.scrollTo;

beforeAll( () => {
	global.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	} as any;
	window.HTMLElement.prototype.scrollTo = vi.fn();
} );

afterAll( () => {
	global.ResizeObserver = originalResizeObserver;
	window.HTMLElement.prototype.scrollTo = originalScrollTo;
} );

const mockUpdateBlockAttributes = vi.fn();
let mockBlockAttributes: Record< string, any > = {};
let mockInspectedElement: {
	clientId: string;
	element: string;
	scrollTop?: number;
} | null = null;
const inspectedElementListeners = new Set< () => void >();
const mockSetInspectedElement = vi.fn(
	( clientId: string, element: string | null, scrollTop?: number ) => {
		mockInspectedElement = element
			? { clientId, element, scrollTop }
			: null;
		inspectedElementListeners.forEach( ( listener ) => listener() );
	}
);
const DEFAULT_SUPPORTED_STYLES = [
	'color',
	'linkColor',
	'headingColor',
	'buttonColor',
	'captionColor',
	'background',
	'backgroundImage',
	'backgroundSize',
	'backgroundGradient',
	'borderColor',
	'borderRadius',
	'borderStyle',
	'borderWidth',
	'padding',
	'margin',
	'textDecoration',
];
let mockBlockSupportedStyles: string[] = DEFAULT_SUPPORTED_STYLES;
const DEFAULT_BLOCK_SUPPORTS: Record< string, any > = {
	color: {
		link: true,
		heading: true,
		button: true,
		caption: true,
	},
	typography: { textDecoration: true },
};
let mockBlockSupports: Record< string, any > = DEFAULT_BLOCK_SUPPORTS;
let mockSettings: Record< string, any > = {
	color: {
		link: true,
		heading: true,
		button: true,
		caption: true,
	},
	typography: {
		textDecoration: true,
	},
	border: {
		color: true,
		radius: true,
		style: true,
		width: true,
	},
	background: {
		backgroundImage: true,
	},
	dimensions: {
		minHeight: true,
	},
	spacing: {
		padding: true,
		margin: true,
	},
};

vi.mock( import( '@wordpress/blocks' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		getBlockSupport: ( _name: unknown, feature: string | string[] ) => {
			const path = Array.isArray( feature ) ? feature : [ feature ];
			return path.reduce< any >(
				( acc, key ) =>
					acc && typeof acc === 'object' ? acc[ key ] : undefined,
				mockBlockSupports
			);
		},
	};
} );

vi.mock( import( '../../../lock-unlock' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		unlock: ( obj: any ) => {
			try {
				return actual.unlock( obj );
			} catch {
				return obj;
			}
		},
	};
} );

vi.mock( import( '@wordpress/compose' ), async ( importOriginal ) => {
	const original = await importOriginal();
	return {
		...original,
		useReducedMotion: () => true,
	};
} );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => {
	const original = await importOriginal();
	return {
		...original,
		useDispatch: ( () => ( {
			updateBlockAttributes: mockUpdateBlockAttributes,
			setInspectedElement: mockSetInspectedElement,
		} ) ) as any,
		useSelect: ( ( mapSelectOrStore: any ) => {
			const selectors = {
				getBlockAttributes: () => mockBlockAttributes,
				getBlockName: () => 'core/paragraph',
				getBlockEditingMode: () => 'default',
				getSelectedBlockClientId: () => 'p1',
				getMultiSelectedBlockClientIds: () => [ 'p1' ],
				hasMultiSelection: () => false,
				getInspectedElement: ( id: string ) =>
					mockInspectedElement?.clientId === id
						? mockInspectedElement.element
						: null,
				getInspectedElementScrollTop: ( id: string ) =>
					mockInspectedElement?.clientId === id
						? mockInspectedElement.scrollTop
						: undefined,
				getBlockSettings: () => [],
				getSettings: () => ( {
					styles: [],
					__internalIsInitialized: true,
				} ),
				getBlockType: () => ( {
					supports: {
						color: {
							link: true,
							heading: true,
							button: true,
							caption: true,
						},
						typography: { textDecoration: true },
					},
				} ),
				getSupportedStyles: ( name?: string ) =>
					name ? mockBlockSupportedStyles : DEFAULT_SUPPORTED_STYLES,
				getBlockNamesByClientId: () => [],
				getBlockCount: () => 0,
				getBlockOrder: () => [],
				getLastFocus: () => null,
				getSectionRootClientId: () => null,
				getEditedContentOnlySection: () => null,
				isZoomOut: () => false,
			};
			if ( typeof mapSelectOrStore === 'function' ) {
				return mapSelectOrStore( () => selectors );
			}
			return selectors;
		} ) as any,
	};
} );

vi.mock( import( '../../iframe' ), () => ( {
	default: ( ( { children, title }: any ) => (
		<iframe title={ title }>{ children }</iframe>
	) ) as any,
} ) );

vi.mock( import( '../../editor-styles' ), () => ( {
	default: ( () => null ) as any,
} ) );

function cleanEmptyObjectRecursive( object: any ): any {
	if ( ! object || typeof object !== 'object' ) {
		return object;
	}
	if ( Array.isArray( object ) ) {
		return object.length ? object : undefined;
	}
	const cleaned: Record< string, any > = {};
	for ( const [ key, value ] of Object.entries( object ) ) {
		const next =
			value && typeof value === 'object'
				? cleanEmptyObjectRecursive( value )
				: value;
		if ( next !== undefined && next !== null ) {
			cleaned[ key ] = next;
		}
	}
	return Object.keys( cleaned ).length ? cleaned : undefined;
}

vi.mock( import( '../../../hooks/utils' ), () => ( {
	useBlockSettings: () => mockSettings,
	cleanEmptyObject: cleanEmptyObjectRecursive,
} ) );

let mockResolvedStyle: Record< string, any > = {};

vi.mock( import( '../../global-styles/inherited-value-context' ), () => ( {
	useResolvedStyle: () => ( { value: mockResolvedStyle } ),
} ) );

vi.mock( import( '../../global-styles/background-panel' ), () => ( {
	default: () => <div data-testid="background-panel">Background Panel</div>,
	BackgroundToolsPanel: () => <div />,
	getAllowedBackgroundClipValues: () => [],
	getBackgroundClipState: () => ( {
		localClip: undefined,
		baseClip: undefined,
		inheritedClip: undefined,
		isTextGradient: false,
		isTextGradientFromBase: false,
		clipsToText: false,
	} ),
	hasBackgroundImageValue: () => false,
	useHasBackgroundPanel: ( s: any ) =>
		!! (
			s?.background?.backgroundImage ||
			s?.background?.gradient ||
			s?.background?.backgroundClip ||
			s?.color?.background
		),
} ) );

vi.mock(
	import( '../../global-styles/border-panel' ),
	async ( importOriginal ) => {
		const actual = await importOriginal();
		return {
			...actual,
			default: () => <div data-testid="border-panel">Border Panel</div>,
			useHasBorderPanel: ( s: any ) =>
				!! (
					s?.border?.color ||
					s?.border?.radius ||
					s?.border?.style ||
					s?.border?.width
				),
		};
	}
);

vi.mock(
	import( '../../global-styles/dimensions-panel' ),
	async ( importOriginal ) => {
		const actual = await importOriginal();
		return {
			...actual,
			default: () => (
				<div data-testid="dimensions-panel">Dimensions Panel</div>
			),
			useHasDimensionsPanel: ( s: any ) =>
				!! (
					s?.spacing?.padding ||
					s?.spacing?.margin ||
					s?.dimensions?.minHeight
				),
		};
	}
);

vi.mock( import( '../../block-styles' ), () => ( {
	default: () => <div data-testid="block-styles">Block Styles</div>,
} ) );

vi.mock( import( '../../block-card' ), () => ( {
	default: () => <div data-testid="block-card">Block Card</div>,
} ) );

function subscribeInspectedElement( listener: () => void ) {
	inspectedElementListeners.add( listener );
	return () => {
		inspectedElementListeners.delete( listener );
	};
}

function getInspectedElementSnapshot() {
	return mockInspectedElement;
}

function TestInspector( {
	blockName = 'core/paragraph',
	clientId = 'p1',
	hasBlockStyles = true,
}: {
	blockName?: string;
	clientId?: string;
	hasBlockStyles?: boolean;
} ) {
	const currentInspected = useSyncExternalStore(
		subscribeInspectedElement,
		getInspectedElementSnapshot
	);
	const inspectedElement =
		currentInspected?.clientId === clientId
			? currentInspected.element
			: null;
	const inspectedElementScrollTop =
		currentInspected?.clientId === clientId
			? currentInspected.scrollTop
			: undefined;
	const mainInspectorRef = useElementDrilldown(
		clientId,
		inspectedElement,
		inspectedElementScrollTop
	);

	return (
		<>
			<div
				ref={ mainInspectorRef }
				className="block-editor-block-inspector"
				hidden={ Boolean( inspectedElement ) }
			>
				<BlockCard />
				<StylesTab
					blockName={ blockName }
					clientId={ clientId }
					hasBlockStyles={ hasBlockStyles }
					isSectionBlock={ false }
				/>
				<ToolsPanel
					label="Elements"
					panelId={ clientId }
					resetAll={ () =>
						mockUpdateBlockAttributes( clientId, {
							style: undefined,
						} )
					}
				>
					<BlockElementsPanel
						clientId={ clientId }
						name={ blockName }
					/>
				</ToolsPanel>
			</div>
			{ inspectedElement && (
				<ElementScreen
					blockName={ blockName }
					clientId={ clientId }
					element={ inspectedElement }
					onBack={ () => mockSetInspectedElement( clientId, null ) }
				/>
			) }
		</>
	);
}

describe( 'Block Inspector Elements ToolsPanel & Whole Panel Drilldown', () => {
	beforeEach( () => {
		mockUpdateBlockAttributes.mockClear();
		mockSetInspectedElement.mockClear();
		mockInspectedElement = null;
		mockBlockAttributes = {};
		mockResolvedStyle = {};
		mockBlockSupportedStyles = DEFAULT_SUPPORTED_STYLES;
		mockBlockSupports = DEFAULT_BLOCK_SUPPORTS;
		mockSettings = {
			color: {
				link: true,
				heading: true,
				button: true,
				caption: true,
			},
			typography: {
				textDecoration: true,
			},
			border: {
				color: true,
				radius: true,
				style: true,
				width: true,
			},
			background: {
				backgroundImage: true,
			},
			dimensions: {
				minHeight: true,
			},
			spacing: {
				padding: true,
				margin: true,
			},
		};
	} );

	it( 'renders Elements as a ToolsPanel with default items Link, Button, Heading, Caption', () => {
		render( <TestInspector blockName="core/paragraph" clientId="p1" /> );

		// ToolsPanel label.
		expect(
			screen.getByRole( 'heading', { name: 'Elements' } )
		).toBeInTheDocument();

		// Default shown items.
		expect(
			screen.getByRole( 'button', { name: 'Link' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Button' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Heading' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Caption' } )
		).toBeInTheDocument();

		// H1-H6 are optional items not shown by default.
		expect(
			screen.queryByRole( 'button', { name: 'H1' } )
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'H2' } )
		).not.toBeInTheDocument();
	} );

	it( 'provides optional H1-H6 controls via the ToolsPanel options menu when heading is supported', async () => {
		const user = userEvent.setup();
		render( <TestInspector blockName="core/group" clientId="g1" /> );

		// ToolsPanel options button.
		const optionsButton = screen.getByRole( 'button', {
			name: 'Elements options',
		} );
		expect( optionsButton ).toBeInTheDocument();

		await user.click( optionsButton );

		// Menu shows optional items H1 through H6.
		expect(
			screen.getByRole( 'menuitemcheckbox', { name: /H1/ } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'menuitemcheckbox', { name: /H2/ } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'menuitemcheckbox', { name: /H6/ } )
		).toBeInTheDocument();
	} );

	it( 'automatically displays an optional heading level item when style.elements has values for it', () => {
		mockBlockAttributes = {
			style: {
				elements: {
					h3: {
						color: {
							text: '#ff0000',
						},
					},
				},
			},
		};

		render( <TestInspector blockName="core/group" clientId="g1" /> );

		// H3 has value, so it is automatically rendered in the panel.
		expect(
			screen.getByRole( 'button', { name: 'H3' } )
		).toBeInTheDocument();
		// Other optional heading levels without values remain hidden.
		expect(
			screen.queryByRole( 'button', { name: 'H1' } )
		).not.toBeInTheDocument();
	} );

	it( 'resets an element style when deselected via ToolsPanel menu', async () => {
		const user = userEvent.setup();
		mockBlockAttributes = {
			style: {
				elements: {
					link: {
						color: { text: '#0000ff' },
					},
				},
			},
		};

		render( <TestInspector blockName="core/paragraph" clientId="p1" /> );

		// Open ToolsPanel options.
		await user.click(
			screen.getByRole( 'button', { name: 'Elements options' } )
		);

		// Click Link reset menuitem to deselect it.
		const linkItem = screen.getByRole( 'menuitem', {
			name: 'Link, reset to default',
		} );
		await user.click( linkItem );

		expect( mockUpdateBlockAttributes ).toHaveBeenCalledWith( 'p1', {
			style: undefined,
		} );
	} );

	it( 'drills down whole panel replacing BlockCard and BlockStyles, and returns on Back', async () => {
		const user = userEvent.setup();
		render(
			<TestInspector
				blockName="core/paragraph"
				clientId="p1"
				hasBlockStyles
			/>
		);

		// Initial root screen, BlockCard and BlockStyles are present.
		expect( screen.getByTestId( 'block-card' ) ).toBeInTheDocument();
		expect( screen.getByTestId( 'block-styles' ) ).toBeInTheDocument();
		expect(
			screen.getByRole( 'heading', { name: 'Elements' } )
		).toBeInTheDocument();

		// Drill down into Link element.
		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );

		// Inside ElementScreen, main inspector is hidden (kept mounted) so BlockCard and BlockStyles are not visible.
		expect( screen.getByTestId( 'block-card' ) ).not.toBeVisible();
		expect( screen.getByTestId( 'block-styles' ) ).not.toBeVisible();

		// Link screen header.
		expect(
			screen.getByRole( 'heading', { name: 'Link' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Back' } )
		).toBeInTheDocument();

		// States dropdown button is rendered.
		const statesButton = screen.getByRole( 'button', { name: 'States' } );
		expect( statesButton ).toBeInTheDocument();

		// Element description is rendered.
		expect(
			screen.getByText( 'Manage the appearance of links.' )
		).toBeInTheDocument();

		// Element preview is rendered.
		expect( screen.getByTestId( 'element-preview' ) ).toBeInTheDocument();

		// Panels for Link are rendered.
		expect( screen.getByTestId( 'background-panel' ) ).toBeInTheDocument();
		expect( screen.getByTestId( 'border-panel' ) ).toBeInTheDocument();
		expect( screen.getByTestId( 'dimensions-panel' ) ).toBeInTheDocument();

		// Click States dropdown button and select Hover.
		await user.click( statesButton );
		expect(
			await screen.findByRole( 'menuitem', { name: 'Reset all styles' } )
		).toBeInTheDocument();
		const hoverChoice = await screen.findByRole( 'menuitemradio', {
			name: 'Hover',
		} );
		expect( hoverChoice ).toBeInTheDocument();
		await user.click( hoverChoice );

		// Active state badge is visible, and header button remains labeled States.
		expect(
			screen.getByRole( 'button', { name: 'Hover' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'States' } )
		).toBeInTheDocument();

		// Click Back button.
		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );

		// Back on root screen, BlockCard and BlockStyles are restored.
		expect( screen.getByTestId( 'block-card' ) ).toBeInTheDocument();
		expect( screen.getByTestId( 'block-styles' ) ).toBeInTheDocument();
		expect(
			screen.getByRole( 'heading', { name: 'Elements' } )
		).toBeInTheDocument();
	} );

	it( 'drills down into optional H2 heading level element with H2 title and no pseudo states', async () => {
		const user = userEvent.setup();
		mockBlockAttributes = {
			style: {
				elements: {
					h2: {
						typography: { fontSize: '24px' },
					},
				},
			},
		};

		render( <TestInspector blockName="core/group" clientId="g1" /> );

		// H2 button is shown because it has style.
		await user.click( screen.getByRole( 'button', { name: 'H2' } ) );

		// Screen has H2 title.
		expect(
			screen.getByRole( 'heading', { name: 'H2' } )
		).toBeInTheDocument();

		// Description is rendered.
		expect(
			screen.getByText( 'Manage the appearance of level 2 headings.' )
		).toBeInTheDocument();

		// Headings do not have pseudo states, so States button is not rendered.
		expect(
			screen.queryByRole( 'button', { name: 'States' } )
		).not.toBeInTheDocument();

		// BlockCard is hidden while drilled down.
		expect( screen.getByTestId( 'block-card' ) ).not.toBeVisible();
	} );

	it( 'restores sidebar scroll position when navigating back from ElementScreen', async () => {
		const user = userEvent.setup();
		render(
			<div
				data-testid="sidebar-scroll-container"
				className="interface-interface-skeleton__sidebar"
				style={ { overflowY: 'auto', height: '500px' } }
			>
				<TestInspector blockName="core/paragraph" clientId="p1" />
			</div>
		);

		const scrollContainer = screen.getByTestId(
			'sidebar-scroll-container'
		);

		// Simulate user having scrolled down in the sidebar to the Elements panel.
		scrollContainer.scrollTop = 420;

		// Drill down into Link element.
		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );

		// Inside ElementScreen, header is visible, sidebar is scrolled to 0.
		expect(
			screen.getByRole( 'heading', { name: 'Link' } )
		).toBeInTheDocument();
		expect( scrollContainer.scrollTop ).toBe( 0 );
		const backButton = screen.getByRole( 'button', { name: 'Back' } );
		expect( backButton ).not.toHaveFocus();
		expect( screen.getByRole( 'heading', { name: 'Link' } ) ).toHaveFocus();

		// Click the Back button.
		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );

		// Wait for requestAnimationFrame scroll restoration.
		await new Promise( ( resolve ) => requestAnimationFrame( resolve ) );

		// Back on root screen, sidebar scroll position is restored to 420.
		expect(
			screen.getByRole( 'heading', { name: 'Elements' } )
		).toBeInTheDocument();
		expect( scrollContainer.scrollTop ).toBe( 420 );
	} );

	it( 'filters out controls disabled on the parent block supports in ElementScreen', async () => {
		const user = userEvent.setup();
		// Parent block disables background supports (e.g. background.backgroundImage), even though theme.json settings enable them.
		mockBlockSupportedStyles = [
			'color',
			'linkColor',
			'borderColor',
			'borderRadius',
			'padding',
			'textDecoration',
		];

		render( <TestInspector blockName="core/paragraph" clientId="p1" /> );

		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );

		expect(
			screen.getByRole( 'heading', { name: 'Link' } )
		).toBeInTheDocument();
		expect(
			screen.queryByTestId( 'background-panel' )
		).not.toBeInTheDocument();
		expect( screen.getByTestId( 'border-panel' ) ).toBeInTheDocument();
		expect( screen.getByTestId( 'dimensions-panel' ) ).toBeInTheDocument();
	} );

	it( 'does not write nested elements keys when setting text color in default or :hover state', async () => {
		const user = userEvent.setup();
		mockSettings = {
			...mockSettings,
			color: {
				...mockSettings.color,
				text: true,
				palette: {
					theme: [
						{
							name: 'Vivid red',
							slug: 'vivid-red',
							color: '#cf2e2e',
						},
					],
				},
			},
		};

		render( <TestInspector blockName="core/paragraph" clientId="p1" /> );

		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );

		// Set color in default state.
		await user.click( screen.getByRole( 'button', { name: 'Color' } ) );
		await user.click(
			screen.getByRole( 'option', { name: /Vivid red/i } )
		);

		expect( mockUpdateBlockAttributes ).toHaveBeenCalledWith( 'p1', {
			style: {
				elements: {
					link: {
						color: {
							text: 'var:preset|color|vivid-red',
						},
					},
				},
			},
		} );
		const defaultCall =
			mockUpdateBlockAttributes.mock.calls.at( -1 )?.[ 1 ];
		expect( defaultCall?.style?.elements?.link?.elements ).toBeUndefined();

		mockUpdateBlockAttributes.mockClear();

		// Switch to :hover state and set color.
		await user.click( screen.getByRole( 'button', { name: 'States' } ) );
		await user.click(
			await screen.findByRole( 'menuitemradio', { name: 'Hover' } )
		);
		await user.click( screen.getByRole( 'button', { name: 'Color' } ) );
		await user.click(
			screen.getByRole( 'option', { name: /Vivid red/i } )
		);

		expect( mockUpdateBlockAttributes ).toHaveBeenCalledWith( 'p1', {
			style: {
				elements: {
					link: {
						':hover': {
							color: {
								text: 'var:preset|color|vivid-red',
							},
						},
					},
				},
			},
		} );
		const hoverCall = mockUpdateBlockAttributes.mock.calls.at( -1 )?.[ 1 ];
		expect(
			hoverCall?.style?.elements?.link?.[ ':hover' ]?.elements
		).toBeUndefined();
	} );

	it( 'requires both block.json support and theme.json setting to show an element', () => {
		// Theme disables button, block supports link & button.
		mockSettings = {
			...mockSettings,
			color: {
				link: true,
				button: false,
				heading: true,
				caption: true,
			},
		};

		const { rerender } = render(
			<TestInspector blockName="core/paragraph" clientId="p1" />
		);

		expect(
			screen.getByRole( 'button', { name: 'Link' } )
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Button' } )
		).not.toBeInTheDocument();

		// Theme enables button, but block.json does not support button.
		mockSettings = {
			...mockSettings,
			color: {
				link: true,
				button: true,
				heading: true,
				caption: true,
			},
		};
		mockBlockSupports = {
			color: {
				link: true,
				button: false,
				heading: true,
				caption: true,
			},
		};

		rerender( <TestInspector blockName="core/paragraph" clientId="p2" /> );

		expect(
			screen.getByRole( 'button', { name: 'Link' } )
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Button' } )
		).not.toBeInTheDocument();
	} );

	it( 'navigates back to root when switching clientId mid drilldown', async () => {
		const user = userEvent.setup();
		const { rerender } = render(
			<TestInspector blockName="core/paragraph" clientId="p1" />
		);

		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );
		expect(
			screen.getByRole( 'heading', { name: 'Link' } )
		).toBeInTheDocument();

		rerender( <TestInspector blockName="core/paragraph" clientId="p2" /> );

		expect(
			screen.getByRole( 'heading', { name: 'Elements' } )
		).toBeInTheDocument();
		expect(
			screen.queryByTestId( 'elements-drilldown-screen' )
		).not.toBeInTheDocument();
	} );

	it( 'resets only the active pseudo state when clicking Reset styles while viewing :hover', async () => {
		const user = userEvent.setup();
		mockBlockAttributes = {
			style: {
				elements: {
					link: {
						color: { text: '#111111' },
						':hover': {
							color: { text: '#cf2e2e' },
						},
					},
				},
			},
		};

		render( <TestInspector blockName="core/paragraph" clientId="p1" /> );

		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );
		expect(
			await screen.findByRole( 'heading', { name: 'Link' } )
		).toBeInTheDocument();
		await user.click( screen.getByRole( 'button', { name: 'States' } ) );
		await user.click(
			await screen.findByRole( 'menuitemradio', { name: 'Hover' } )
		);
		await user.click(
			screen.getByRole( 'menuitem', { name: 'Reset Hover styles' } )
		);

		expect( mockUpdateBlockAttributes ).toHaveBeenCalledWith( 'p1', {
			style: {
				elements: {
					link: {
						color: { text: '#111111' },
					},
				},
			},
		} );
	} );

	it( 'writes style.elements.link.typography.textDecoration when setting textDecoration in Link screen', async () => {
		const user = userEvent.setup();

		render( <TestInspector blockName="core/paragraph" clientId="p1" /> );

		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );
		await user.click( screen.getByRole( 'button', { name: 'None' } ) );

		expect( mockUpdateBlockAttributes ).toHaveBeenCalledWith( 'p1', {
			style: {
				elements: {
					link: {
						typography: {
							textDecoration: 'none',
						},
					},
				},
			},
		} );
	} );

	it( 'preserves inherited pseudo state values when switching to Hover', async () => {
		const user = userEvent.setup();
		mockResolvedStyle = {
			elements: {
				link: {
					':hover': {
						typography: {
							textDecoration: 'none',
						},
					},
				},
			},
		};

		render( <TestInspector blockName="core/paragraph" clientId="p1" /> );

		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );
		expect(
			screen.getByRole( 'button', { name: 'None' } )
		).toHaveAttribute( 'aria-pressed', 'false' );

		await user.click( screen.getByRole( 'button', { name: 'States' } ) );
		await user.click(
			await screen.findByRole( 'menuitemradio', { name: 'Hover' } )
		);

		expect(
			screen.getByRole( 'button', { name: 'None' } )
		).toHaveAttribute( 'aria-pressed', 'true' );
	} );

	it( 'supports switching to :focus, :focus-visible, and :active states in ElementScreen', async () => {
		const user = userEvent.setup();

		render( <TestInspector blockName="core/paragraph" clientId="p1" /> );

		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );

		for ( const [ label, pseudoKey, buttonName, expectedValue ] of [
			[ 'Focus', ':focus', 'None', 'none' ],
			[ 'Focus-visible', ':focus-visible', 'Underline', 'underline' ],
			[ 'Active', ':active', 'None', 'none' ],
		] as const ) {
			mockUpdateBlockAttributes.mockClear();
			await user.click(
				screen.getByRole( 'button', { name: 'States' } )
			);
			await user.click(
				await screen.findByRole( 'menuitemradio', { name: label } )
			);
			await user.click(
				screen.getByRole( 'button', { name: buttonName } )
			);

			expect( mockUpdateBlockAttributes ).toHaveBeenCalledWith( 'p1', {
				style: {
					elements: {
						link: {
							[ pseudoKey ]: {
								typography: {
									textDecoration: expectedValue,
								},
							},
						},
					},
				},
			} );
		}
	} );

	it( 'applies block default before theme :hover in Hover inherited styles (0,1,1 beats 0,1,0)', async () => {
		const user = userEvent.setup();
		mockBlockAttributes = {
			style: {
				elements: {
					link: {
						typography: {
							textDecoration: 'none',
						},
					},
				},
			},
		};
		mockResolvedStyle = {
			elements: {
				link: {
					':hover': {
						typography: {
							textDecoration: 'underline',
						},
					},
				},
			},
		};

		render( <TestInspector blockName="core/paragraph" clientId="p1" /> );

		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );
		await user.click( screen.getByRole( 'button', { name: 'States' } ) );
		await user.click(
			await screen.findByRole( 'menuitemradio', { name: 'Hover' } )
		);

		expect(
			screen.getByRole( 'button', { name: 'None' } )
		).toHaveAttribute( 'aria-pressed', 'true' );
		expect(
			screen.getByRole( 'button', { name: 'Underline' } )
		).toHaveAttribute( 'aria-pressed', 'false' );
	} );

	it( 'displays active state badge and scoped reset label when switching pseudo states', async () => {
		const user = userEvent.setup();
		render( <TestInspector blockName="core/paragraph" clientId="p1" /> );

		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );

		await user.click( screen.getByRole( 'button', { name: 'States' } ) );
		await user.click(
			await screen.findByRole( 'menuitemradio', { name: 'Hover' } )
		);
		expect(
			screen.getByRole( 'button', { name: 'Hover' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'menuitem', {
				name: 'Reset Hover styles',
			} )
		).toBeInTheDocument();

		await user.click(
			screen.getByRole( 'menuitemradio', { name: 'Focus' } )
		);
		expect(
			screen.getByRole( 'button', { name: 'Focus' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'menuitem', {
				name: 'Reset Focus styles',
			} )
		).toBeInTheDocument();

		await user.click(
			screen.getByRole( 'menuitemradio', { name: 'Active' } )
		);
		expect(
			screen.getByRole( 'button', { name: 'Active' } )
		).toBeInTheDocument();
	} );

	it( 'preserves inline ElementsEdit controls when editing a non default block style state', () => {
		const mockSetAttributes = vi.fn();
		render(
			<SlotFillProvider>
				<BlockEditContextProvider
					value={ {
						clientId: 'p1',
						isSelected: true,
						name: 'core/paragraph',
						[ mayDisplayControlsKey ]: true,
					} }
				>
					<BlockStyleStateProvider
						value={ { viewport: 'mobile', pseudo: 'default' } }
					>
						<ElementsEdit
							clientId="p1"
							name="core/paragraph"
							setAttributes={ mockSetAttributes }
							settings={ {
								...mockSettings,
								color: {
									...mockSettings.color,
									custom: true,
								},
							} }
						/>
						<InspectorControls.Slot
							group="elements"
							label="Elements"
						/>
					</BlockStyleStateProvider>
				</BlockEditContextProvider>
			</SlotFillProvider>
		);

		expect(
			screen.getByRole( 'button', { name: 'Link' } )
		).toBeInTheDocument();
		expect(
			screen.queryByTestId( 'elements-drilldown-screen' )
		).not.toBeInTheDocument();
	} );

	it( 'keeps main inspector mounted across drill down and Back', async () => {
		const user = userEvent.setup();
		render(
			<TestInspector
				blockName="core/paragraph"
				clientId="p1"
				hasBlockStyles
			/>
		);

		const initialBlockCard = screen.getByTestId( 'block-card' );
		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );
		expect( initialBlockCard ).not.toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );
		expect( screen.getByTestId( 'block-card' ) ).toBe( initialBlockCard );
		expect( initialBlockCard ).toBeVisible();
	} );

	it( 'does not restore old scrollTop or steal focus when switching clientId mid drilldown', async () => {
		const user = userEvent.setup();
		const { rerender } = render(
			<div style={ { overflowY: 'auto' } } data-testid="scroll-container">
				<TestInspector blockName="core/paragraph" clientId="p1" />
			</div>
		);

		const scrollContainer = screen.getByTestId( 'scroll-container' );
		scrollContainer.scrollTop = 180;

		await user.click( screen.getByRole( 'button', { name: 'Link' } ) );
		expect( scrollContainer.scrollTop ).toBe( 0 );

		// Simulate another control (e.g. canvas) having focus when switching blocks.
		const externalButton = document.createElement( 'button' );
		document.body.appendChild( externalButton );
		externalButton.focus();

		scrollContainer.scrollTop = 25;
		rerender(
			<div style={ { overflowY: 'auto' } } data-testid="scroll-container">
				<TestInspector blockName="core/paragraph" clientId="p2" />
			</div>
		);

		expect( scrollContainer.scrollTop ).toBe( 25 );
		expect( externalButton ).toHaveFocus();
		externalButton.remove();
	} );

	it( 'skips ElementsInspectorControl fill when no elements are available', () => {
		render(
			<SlotFillProvider>
				<BlockEditContextProvider
					value={ {
						clientId: 'p1',
						name: 'core/unknown-no-elements',
						isSelected: true,
						[ mayDisplayControlsKey ]: true,
					} }
				>
					<BlockStyleStateProvider
						value={ { viewport: 'default', pseudo: 'default' } }
					>
						<InspectorControls.Slot group="elements" />
						<ElementsEdit
							clientId="p1"
							name="core/unknown-no-elements"
							setAttributes={ mockUpdateBlockAttributes }
							settings={ {} }
						/>
					</BlockStyleStateProvider>
				</BlockEditContextProvider>
			</SlotFillProvider>
		);

		expect(
			screen.queryByRole( 'heading', { name: 'Elements' } )
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Link' } )
		).not.toBeInTheDocument();
	} );

	it( 'wires resetAllFilter through ElementsStateInspectorControl in non default block states', async () => {
		const user = userEvent.setup();
		mockBlockAttributes = {
			style: {
				':hover': {
					elements: {
						link: {
							color: { text: '#ff0000' },
						},
					},
				},
			},
		};
		const setAttributes = vi.fn();

		render(
			<SlotFillProvider>
				<BlockEditContextProvider
					value={ {
						clientId: 'p1',
						name: 'core/paragraph',
						isSelected: true,
						[ mayDisplayControlsKey ]: true,
					} }
				>
					<BlockStyleStateProvider
						value={ { viewport: 'default', pseudo: ':hover' } }
					>
						<InspectorControls.Slot
							group="elements"
							label="Elements"
						/>
						<ElementsEdit
							clientId="p1"
							name="core/paragraph"
							setAttributes={ setAttributes }
							settings={ {
								...mockSettings,
								color: {
									...mockSettings.color,
									custom: true,
								},
							} }
						/>
					</BlockStyleStateProvider>
				</BlockEditContextProvider>
			</SlotFillProvider>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Elements options' } )
		);
		await user.click(
			screen.getByRole( 'menuitem', { name: 'Reset all' } )
		);

		expect( mockUpdateBlockAttributes ).toHaveBeenCalledWith(
			[ 'p1' ],
			{ p1: { style: undefined } },
			true
		);
	} );

	it( 'does not render Elements controls when mayDisplayControlsKey is false', () => {
		render(
			<SlotFillProvider>
				<BlockEditContextProvider
					value={ {
						clientId: 'p1',
						name: 'core/paragraph',
						isSelected: true,
						[ mayDisplayControlsKey ]: false,
					} }
				>
					<BlockStyleStateProvider
						value={ { viewport: 'default', pseudo: 'default' } }
					>
						<InspectorControls.Slot
							group="elements"
							label="Elements"
						/>
						<ElementsEdit
							clientId="p1"
							name="core/paragraph"
							setAttributes={ mockUpdateBlockAttributes }
							settings={ {
								...mockSettings,
								color: {
									...mockSettings.color,
									custom: true,
								},
							} }
						/>
					</BlockStyleStateProvider>
				</BlockEditContextProvider>
			</SlotFillProvider>
		);

		expect(
			screen.queryByRole( 'heading', { name: 'Elements' } )
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Link' } )
		).not.toBeInTheDocument();
	} );
} );
