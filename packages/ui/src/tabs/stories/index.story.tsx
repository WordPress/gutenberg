import type { Meta, StoryObj } from '@storybook/react-vite';
import { close, link, more, wordpress } from '@wordpress/icons';
import * as Tabs from '../';
import * as Tooltip from '../../tooltip';
import { Icon } from '../../icon';
import * as Card from '../../card';
import * as Dialog from '../../dialog';
import { IconButton } from '../../icon-button';
import * as Popover from '../../popover';
import { Stack } from '../../stack';
import { Text } from '../../text';

const meta: Meta< typeof Tabs.Root > = {
	title: 'Components/@wordpress-ui/Tabs',
	id: 'design-system-components-tabs',
	component: Tabs.Root,
	tags: [ 'manifest' ],
	subcomponents: {
		'Tabs.List': Tabs.List,
		'Tabs.Tab': Tabs.Tab,
		'Tabs.Panel': Tabs.Panel,
	},
	parameters: {
		componentStatus: {
			status: 'recommended',
			whereUsed: 'global',
		},
	},
};
export default meta;

const ThemedParagraph = ( { children }: { children: React.ReactNode } ) => {
	return (
		<p
			style={ {
				color: 'var( --wpds-color-foreground-content-neutral )',
			} }
		>
			{ children }
		</p>
	);
};

export const Default: StoryObj< typeof Tabs.Root > = {
	args: {
		defaultValue: 'tab1',
		children: [
			<Tabs.List key="list">
				<Tabs.Tab value="tab1">Tab 1</Tabs.Tab>
				<Tabs.Tab value="tab2">Tab 2</Tabs.Tab>
				<Tabs.Tab value="tab3">Tab 3</Tabs.Tab>
			</Tabs.List>,
			<Tabs.Panel value="tab1" key="panel-tab1">
				<ThemedParagraph>Selected tab: Tab 1</ThemedParagraph>
			</Tabs.Panel>,
			<Tabs.Panel value="tab2" key="panel-tab2">
				<ThemedParagraph>Selected tab: Tab 2</ThemedParagraph>
			</Tabs.Panel>,
			<Tabs.Panel value="tab3" key="panel-tab3">
				<ThemedParagraph>Selected tab: Tab 3</ThemedParagraph>
			</Tabs.Panel>,
		],
	},
};

export const Minimal: StoryObj< typeof Tabs.Root > = {
	args: {
		...Default.args,
		children: [
			<Tabs.List variant="minimal" key="list">
				<Tabs.Tab value="tab1">Tab 1</Tabs.Tab>
				<Tabs.Tab value="tab2">Tab 2</Tabs.Tab>
				<Tabs.Tab value="tab3">Tab 3</Tabs.Tab>
			</Tabs.List>,
			<Tabs.Panel value="tab1" key="panel-tab1">
				<ThemedParagraph>Selected tab: Tab 1</ThemedParagraph>
			</Tabs.Panel>,
			<Tabs.Panel value="tab2" key="panel-tab2">
				<ThemedParagraph>Selected tab: Tab 2</ThemedParagraph>
			</Tabs.Panel>,
			<Tabs.Panel value="tab3" key="panel-tab3">
				<ThemedParagraph>Selected tab: Tab 3</ThemedParagraph>
			</Tabs.Panel>,
		],
	},
};

export const SizeAndOverflowPlayground: StoryObj< typeof Tabs.Root > = {
	render: function SizeAndOverflowPlaygroundRender( props ) {
		return (
			<div>
				<div
					style={ {
						maxWidth: '40rem',
						marginBottom: '1rem',
						color: 'var( --wpds-color-foreground-content-neutral )',
					} }
				>
					<p>
						This story helps understand how the TabList component
						behaves under different conditions. The container below
						(with the dotted red border) can be horizontally
						resized, and it has a bit of padding to be out of the
						way of the TabList.
					</p>
					<p>Try the following:</p>
					<ul>
						<li>
							<strong>Small container</strong> that causes tabs to
							overflow with scroll.
						</li>
						<li>
							<strong>Large container</strong> that exceeds the
							normal width of the tabs. The tabs keep the width of
							their labels, and the separator spans the container.
						</li>
					</ul>
				</div>
				<Tabs.Root
					{ ...props }
					style={ {
						...props.style,
						width: '20rem',
						border: '2px dotted red',
						padding: '1rem',
						resize: 'horizontal',
						overflow: 'auto',
					} }
				>
					<Tabs.List>
						<Tabs.Tab value="tab1">
							Label with multiple words
						</Tabs.Tab>
						<Tabs.Tab value="tab2">Short</Tabs.Tab>
						<Tabs.Tab value="tab3">
							Hippopotomonstrosesquippedaliophobia
						</Tabs.Tab>
						<Tabs.Tab value="tab4">Tab 4</Tabs.Tab>
						<Tabs.Tab value="tab5">Tab 5</Tabs.Tab>
					</Tabs.List>

					<Tabs.Panel value="tab1">
						<ThemedParagraph>Selected tab: Tab 1</ThemedParagraph>
						<ThemedParagraph>
							(Label with multiple words)
						</ThemedParagraph>
					</Tabs.Panel>
					<Tabs.Panel value="tab2">
						<ThemedParagraph>Selected tab: Tab 2</ThemedParagraph>
						<ThemedParagraph>(Short)</ThemedParagraph>
					</Tabs.Panel>
					<Tabs.Panel value="tab3">
						<ThemedParagraph>Selected tab: Tab 3</ThemedParagraph>
						<ThemedParagraph>
							(Hippopotomonstrosesquippedaliophobia)
						</ThemedParagraph>
					</Tabs.Panel>
					<Tabs.Panel value="tab4">
						<ThemedParagraph>Selected tab: Tab 4</ThemedParagraph>
					</Tabs.Panel>
					<Tabs.Panel value="tab5">
						<ThemedParagraph>Selected tab: Tab 5</ThemedParagraph>
					</Tabs.Panel>
				</Tabs.Root>
			</div>
		);
	},
	args: {
		...Default.args,
		defaultValue: 'tab4',
	},
};

export const Vertical: StoryObj< typeof Tabs.Root > = {
	args: {
		...Default.args,
		orientation: 'vertical',
		style: {
			minWidth: '320px',
			display: 'grid',
			gridTemplateColumns: '120px 1fr',
			gap: '24px',
		},
	},
};

export const WithDisabledTab: StoryObj< typeof Tabs.Root > = {
	args: {
		...Default.args,
		defaultValue: 'tab3',
		children: [
			<Tabs.List key="list">
				<Tabs.Tab value="tab1" disabled>
					Tab 1
				</Tabs.Tab>
				<Tabs.Tab value="tab2">Tab 2</Tabs.Tab>
				<Tabs.Tab value="tab3">Tab 3</Tabs.Tab>
			</Tabs.List>,
			<Tabs.Panel value="tab1" key="panel-tab1">
				<ThemedParagraph>Selected tab: Tab 1</ThemedParagraph>
			</Tabs.Panel>,
			<Tabs.Panel value="tab2" key="panel-tab2">
				<ThemedParagraph>Selected tab: Tab 2</ThemedParagraph>
			</Tabs.Panel>,
			<Tabs.Panel value="tab3" key="panel-tab3">
				<ThemedParagraph>Selected tab: Tab 3</ThemedParagraph>
			</Tabs.Panel>,
		],
	},
};

const tabWithIconsData = [
	{
		value: 'tab1',
		label: 'Tab one',
		icon: wordpress,
	},
	{
		value: 'tab2',
		label: 'Tab two',
		icon: link,
	},
	{
		value: 'tab3',
		label: 'Tab three',
		icon: more,
	},
];

export const WithTabIconsAndTooltips: StoryObj< typeof Tabs.Root > = {
	args: {
		...Default.args,
		children: [
			<Tabs.List key="list">
				{ tabWithIconsData.map( ( { value, label, icon } ) => (
					<Tooltip.Root key={ value }>
						<Tooltip.Trigger
							aria-label={ label }
							render={ <Tabs.Tab value={ value } /> }
						>
							<Icon icon={ icon } size={ 20 } />
						</Tooltip.Trigger>
						<Tooltip.Popup
							positioner={
								<Tooltip.Positioner align="center" side="top" />
							}
						>
							{ label }
						</Tooltip.Popup>
					</Tooltip.Root>
				) ) }
			</Tabs.List>,
			tabWithIconsData.map( ( { value, label } ) => (
				<Tabs.Panel value={ value } key={ value }>
					<ThemedParagraph>Selected tab: { label }</ThemedParagraph>
				</Tabs.Panel>
			) ),
		],
	},
};

/**
 * With `fill`, horizontal tabs share the width of the list equally, with their
 * labels centered. It suits a few short labels or icons in a narrow container.
 * Labels that don't fit still make the list scroll.
 */
export const Fill: StoryObj< typeof Tabs.Root > = {
	render: ( props ) => (
		<Stack direction="column" gap="xl" style={ { width: 280 } }>
			<Tabs.Root { ...props } defaultValue="tab1">
				<Tabs.List fill>
					{ tabWithIconsData.map( ( { value, label, icon } ) => (
						<Tooltip.Root key={ value }>
							<Tooltip.Trigger
								aria-label={ label }
								render={ <Tabs.Tab value={ value } /> }
							>
								<Icon icon={ icon } size={ 20 } />
							</Tooltip.Trigger>
							<Tooltip.Popup
								positioner={
									<Tooltip.Positioner
										align="center"
										side="top"
									/>
								}
							>
								{ label }
							</Tooltip.Popup>
						</Tooltip.Root>
					) ) }
				</Tabs.List>
				{ tabWithIconsData.map( ( { value, label } ) => (
					<Tabs.Panel value={ value } key={ value }>
						<ThemedParagraph>
							Selected tab: { label }
						</ThemedParagraph>
					</Tabs.Panel>
				) ) }
			</Tabs.Root>
			<Tabs.Root { ...props } defaultValue="tab1">
				<Tabs.List fill>
					<Tabs.Tab value="tab1">Post</Tabs.Tab>
					<Tabs.Tab value="tab2">Block</Tabs.Tab>
				</Tabs.List>
				<Tabs.Panel value="tab1">
					<ThemedParagraph>Selected tab: Post</ThemedParagraph>
				</Tabs.Panel>
				<Tabs.Panel value="tab2">
					<ThemedParagraph>Selected tab: Block</ThemedParagraph>
				</Tabs.Panel>
			</Tabs.Root>
		</Stack>
	),
};

export const WithPanelsAlwaysMounted: StoryObj< typeof Tabs.Root > = {
	args: {
		...Default.args,
		children: [
			<Tabs.List key="list">
				<Tabs.Tab value="tab1">Tab 1</Tabs.Tab>
				<Tabs.Tab value="tab2">Tab 2</Tabs.Tab>
				<Tabs.Tab value="tab3">Tab 3</Tabs.Tab>
			</Tabs.List>,
			<Tabs.Panel value="tab1" keepMounted key="panel-tab1">
				<ThemedParagraph>Selected tab: Tab 1</ThemedParagraph>
			</Tabs.Panel>,
			<Tabs.Panel value="tab2" keepMounted key="panel-tab2">
				<ThemedParagraph>Selected tab: Tab 2</ThemedParagraph>
			</Tabs.Panel>,
			<Tabs.Panel value="tab3" keepMounted key="panel-tab3">
				<ThemedParagraph>Selected tab: Tab 3</ThemedParagraph>
			</Tabs.Panel>,
		],
	},
};

export const WithNonFocusablePanels: StoryObj< typeof Tabs.Root > = {
	args: {
		...Default.args,
		children: [
			<Tabs.List key="list">
				<Tabs.Tab value="tab1">Tab 1</Tabs.Tab>
				<Tabs.Tab value="tab2">Tab 2</Tabs.Tab>
				<Tabs.Tab value="tab3">Tab 3</Tabs.Tab>
			</Tabs.List>,
			<Tabs.Panel value="tab1" tabIndex={ -1 } key="panel-tab1">
				<ThemedParagraph>Selected tab: Tab 1</ThemedParagraph>
				<ThemedParagraph>
					This tabpanel is not focusable, therefore tabbing into it
					will focus its first tabbable child.
				</ThemedParagraph>
				<button>Focus me</button>
			</Tabs.Panel>,
			<Tabs.Panel value="tab2" tabIndex={ -1 } key="panel-tab2">
				<ThemedParagraph>Selected tab: Tab 2</ThemedParagraph>
				<ThemedParagraph>
					This tabpanel is not focusable, therefore tabbing into it
					will focus its first tabbable child.
				</ThemedParagraph>
				<button>Focus me</button>
			</Tabs.Panel>,
			<Tabs.Panel value="tab3" tabIndex={ -1 } key="panel-tab3">
				<ThemedParagraph>Selected tab: Tab 3</ThemedParagraph>
				<ThemedParagraph>
					This tabpanel is not focusable, therefore tabbing into it
					will focus its first tabbable child.
				</ThemedParagraph>
				<button>Focus me</button>
			</Tabs.Panel>,
		],
	},
};

/**
 * Resize the container to compare painted tab padding with actual overflow.
 */
export const MinimalTabsOverflow: StoryObj< typeof Tabs.Root > = {
	render: () => (
		<div
			style={ {
				width: 140,
				padding: 16,
				resize: 'horizontal',
				overflow: 'auto',
				boxSizing: 'content-box',
			} }
		>
			<Tabs.Root defaultValue="Content">
				<Tabs.List
					variant="minimal"
					aria-label="Resizable minimal tabs"
				>
					{ [ 'Content', 'Settings', 'Preview' ].map( ( label ) => (
						<Tabs.Tab key={ label } value={ label }>
							{ label }
						</Tabs.Tab>
					) ) }
				</Tabs.List>
				{ [ 'Content', 'Settings', 'Preview' ].map( ( label ) => (
					<Tabs.Panel key={ label } value={ label }>
						<ThemedParagraph>{ label } panel</ThemedParagraph>
					</Tabs.Panel>
				) ) }
			</Tabs.Root>
		</div>
	),
};

const portabilityTabs = [
	{ value: 'color', label: 'Color' },
	{ value: 'gradient', label: 'Gradient' },
	{ value: 'image', label: 'Image' },
];

const PortabilityTabs = ( {
	variant,
	fill,
}: {
	variant?: 'default' | 'minimal';
	fill?: boolean;
} ) => (
	<Tabs.Root defaultValue="color">
		<Tabs.List variant={ variant } fill={ fill }>
			{ portabilityTabs.map( ( { value, label } ) => (
				<Tabs.Tab key={ value } value={ value }>
					{ label }
				</Tabs.Tab>
			) ) }
		</Tabs.List>
		{ portabilityTabs.map( ( { value, label } ) => (
			<Tabs.Panel
				key={ value }
				value={ value }
				style={ { paddingBlockStart: 12 } }
			>
				<Text render={ <p /> }>{ label } settings.</Text>
			</Tabs.Panel>
		) ) }
	</Tabs.Root>
);

const ExampleLabel = ( { children }: { children: string } ) => (
	<Text variant="heading-sm" render={ <h3 /> } style={ { margin: 0 } }>
		{ children }
	</Text>
);

const PanelExample = ( { fill }: { fill?: boolean } ) => (
	<div
		style={ {
			width: 280,
			border: '1px solid var( --wpds-color-stroke-surface-neutral )',
			background: 'var( --wpds-color-background-surface-neutral )',
		} }
	>
		<Tabs.Root defaultValue="post">
			{ /* The close button sits on a title row above the tabs, so
			     pressing Tab from a tab moves to its panel. */ }
			<Stack
				direction="row"
				align="center"
				justify="space-between"
				style={ {
					height: 48,
					paddingInline: '16px 8px',
				} }
			>
				<Text
					render={ <h2 /> }
					style={ {
						margin: 0,
						fontWeight:
							'var( --wpds-typography-font-weight-emphasis )',
					} }
				>
					Settings
				</Text>
				<IconButton
					icon={ close }
					label="Close"
					variant="minimal"
					tone="neutral"
					size="compact"
				/>
			</Stack>
			<div style={ { paddingInline: 16 } }>
				<Tabs.List fill={ fill }>
					<Tabs.Tab value="post">Post</Tabs.Tab>
					<Tabs.Tab value="block">Block</Tabs.Tab>
				</Tabs.List>
			</div>
			<Tabs.Panel value="post" style={ { padding: 16 } }>
				<Text render={ <p /> }>Post settings.</Text>
			</Tabs.Panel>
			<Tabs.Panel value="block" style={ { padding: 16 } }>
				<Text render={ <p /> }>Block settings.</Text>
			</Tabs.Panel>
		</Tabs.Root>
	</div>
);

/**
 * Labels sit at the top of the tab list, so the container's padding applies
 * to them as it does to any text. Tabs are as wide as their labels, so the
 * first label lines up with the content around the list. With `fill`, they
 * share the width of the list instead. Neither variant relies on its
 * container for a separator or extra spacing.
 *
 * Each example shows the tabs as wide as their labels, then with `fill`.
 *
 * In a panel, the title and close button sit on their own row above the tabs,
 * so pressing Tab from a tab moves to its panel.
 */
export const PortabilityPanelHeader: StoryObj< typeof Tabs.Root > = {
	name: 'Portability: Panel header',
	render: () => (
		<Stack direction="row" gap="xl" wrap="wrap" align="start">
			<Stack direction="column" gap="sm">
				<ExampleLabel>Default</ExampleLabel>
				<PanelExample />
			</Stack>
			<Stack direction="column" gap="sm">
				<ExampleLabel>Fill</ExampleLabel>
				<PanelExample fill />
			</Stack>
		</Stack>
	),
};

/**
 * Inline in content, the tabs line up with a heading and text above and below
 * them, with no extra wrapper. The minimal variant has no separator.
 */
export const PortabilityInlineInContent: StoryObj< typeof Tabs.Root > = {
	name: 'Portability: Inline in content',
	render: () => (
		<Stack direction="column" gap="lg" style={ { maxWidth: 400 } }>
			<Stack direction="column" gap="xs">
				<Text variant="heading-md" render={ <h2 /> }>
					Background
				</Text>
				<Text render={ <p /> } style={ { margin: 0 } }>
					Choose how the background of the block is filled.
				</Text>
			</Stack>
			<ExampleLabel>Default</ExampleLabel>
			<PortabilityTabs />
			<ExampleLabel>Default with fill</ExampleLabel>
			<PortabilityTabs fill />
			<ExampleLabel>Minimal</ExampleLabel>
			<PortabilityTabs variant="minimal" />
			<ExampleLabel>Minimal with fill</ExampleLabel>
			<PortabilityTabs variant="minimal" fill />
		</Stack>
	),
};

/**
 * In a card, the separator spans the card content and the first label lines up
 * with the card title, unless the tabs fill the card.
 */
export const PortabilityInACard: StoryObj< typeof Tabs.Root > = {
	name: 'Portability: In a card',
	render: () => (
		<Stack direction="column" gap="xl" style={ { maxWidth: 400 } }>
			<Card.Root>
				<Card.Header>
					<Card.Title>Background</Card.Title>
				</Card.Header>
				<Card.Content>
					<PortabilityTabs />
				</Card.Content>
			</Card.Root>
			<Card.Root>
				<Card.Header>
					<Card.Title>Background (fill)</Card.Title>
				</Card.Header>
				<Card.Content>
					<PortabilityTabs fill />
				</Card.Content>
			</Card.Root>
		</Stack>
	),
};

const PopoverExample = ( {
	label,
	fill,
}: {
	label: string;
	fill?: boolean;
} ) => (
	<Popover.Root defaultOpen>
		<Popover.Trigger>{ label }</Popover.Trigger>
		<Popover.Popup>
			<Popover.Title
				style={ { position: 'absolute', clipPath: 'inset(50%)' } }
			>
				Background
			</Popover.Title>
			<div style={ { width: 248 } }>
				<PortabilityTabs variant="minimal" fill={ fill } />
			</div>
		</Popover.Popup>
	</Popover.Root>
);

/**
 * In a popover, a compact mode switch uses the minimal variant, which leaves a
 * smaller gap between the labels and the selection indicator.
 */
export const PortabilityInAPopover: StoryObj< typeof Tabs.Root > = {
	name: 'Portability: In a popover',
	render: () => (
		<Stack direction="row" gap="xl">
			{ /* Each popover gets a column as wide as itself, so the two
			     don't overlap. */ }
			<div style={ { width: 340 } }>
				<PopoverExample label="Open popover" />
			</div>
			<div style={ { width: 340 } }>
				<PopoverExample label="Open popover (fill)" fill />
			</div>
		</Stack>
	),
};

const DialogExample = ( {
	label,
	fill,
}: {
	label: string;
	fill?: boolean;
} ) => (
	<Dialog.Root>
		<Dialog.Trigger>{ label }</Dialog.Trigger>
		<Dialog.Popup>
			<Dialog.Header>
				<Dialog.Title>Background</Dialog.Title>
				<Dialog.CloseIconButton />
			</Dialog.Header>
			<Dialog.Content>
				<PortabilityTabs fill={ fill } />
			</Dialog.Content>
		</Dialog.Popup>
	</Dialog.Root>
);

/**
 * In a dialog, the tabs line up with the dialog title and the content below,
 * unless they fill the dialog.
 */
export const PortabilityInADialog: StoryObj< typeof Tabs.Root > = {
	name: 'Portability: In a dialog',
	render: () => (
		<Stack direction="row" gap="md">
			<DialogExample label="Open dialog" />
			<DialogExample label="Open dialog (fill)" fill />
		</Stack>
	),
};
