import type { Meta, StoryObj } from '@storybook/react-vite';
import { forwardRef, useState } from '@wordpress/element';
import {
	archive,
	brush,
	dashboard,
	layout,
	navigation,
	pages,
	pin,
	settings,
	styles,
} from '@wordpress/icons';
import { Icon } from '../../icon';
import { VisuallyHidden } from '../../visually-hidden';
import * as NavigationMenu from '../';

const meta: Meta< typeof NavigationMenu.Root > = {
	title: 'Design System/Components/NavigationMenu',
	component: NavigationMenu.Root,
	subcomponents: {
		'NavigationMenu.List': NavigationMenu.List,
		'NavigationMenu.Item': NavigationMenu.Item,
		'NavigationMenu.Link': NavigationMenu.Link,
		'NavigationMenu.Trigger': NavigationMenu.Trigger,
		'NavigationMenu.Icon': NavigationMenu.Icon,
		'NavigationMenu.Content': NavigationMenu.Content,
		'NavigationMenu.Popup': NavigationMenu.Popup,
		'NavigationMenu.Portal': NavigationMenu.Portal,
		'NavigationMenu.Positioner': NavigationMenu.Positioner,
		'NavigationMenu.Viewport': NavigationMenu.Viewport,
		'NavigationMenu.Arrow': NavigationMenu.Arrow,
		'NavigationMenu.Backdrop': NavigationMenu.Backdrop,
	},
	argTypes: {
		children: { control: false },
	},
	parameters: {
		componentStatus: {
			status: 'use-with-caution',
			whereUsed: 'global',
		},
	},
};

export default meta;

type Story = StoryObj< typeof NavigationMenu.Root >;

function DefaultPopup( { arrow = false }: { arrow?: boolean } ) {
	return (
		<NavigationMenu.Popup>
			{ arrow && <NavigationMenu.Arrow /> }
			<NavigationMenu.Viewport />
		</NavigationMenu.Popup>
	);
}

function AppearanceLinks() {
	return (
		<NavigationMenu.Root orientation="vertical">
			<NavigationMenu.List>
				<NavigationMenu.Item>
					<NavigationMenu.Link
						href="#themes"
						closeOnClick
						prefix={ <Icon icon={ archive } size={ 16 } /> }
						suffix="12"
					>
						Themes
					</NavigationMenu.Link>
				</NavigationMenu.Item>
				<NavigationMenu.Item>
					<NavigationMenu.Link
						href="#patterns"
						closeOnClick
						prefix={ <Icon icon={ archive } size={ 16 } /> }
					>
						Patterns
					</NavigationMenu.Link>
				</NavigationMenu.Item>
				<NavigationMenu.Item>
					<NavigationMenu.Link
						href="https://wordpress.org"
						closeOnClick
						openInNewTab
					>
						WordPress.org
					</NavigationMenu.Link>
				</NavigationMenu.Item>
			</NavigationMenu.List>
		</NavigationMenu.Root>
	);
}

export const FlatNavigation: Story = {
	render: function Render() {
		const RouterLink = forwardRef<
			HTMLAnchorElement,
			React.ComponentProps< 'a' >
		>( function UnforwardedRouterLink( { children, ...props }, ref ) {
			return (
				<a ref={ ref } data-router-link="true" { ...props }>
					{ children }
				</a>
			);
		} );

		return (
			<NavigationMenu.Root aria-label="Editor">
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="#dashboard">
							Dashboard
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="#posts" active>
							Posts
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							href="#pages"
							render={ <RouterLink /> }
						>
							Pages
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
			</NavigationMenu.Root>
		);
	},
};

export const FlyoutNavigation: Story = {
	render: function Render() {
		return (
			<NavigationMenu.Root aria-label="Editor">
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="#dashboard">
							Dashboard
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item value="appearance">
						<NavigationMenu.Trigger>
							Appearance
						</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<AppearanceLinks />
						</NavigationMenu.Content>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="#settings">
							Settings
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<DefaultPopup arrow />
			</NavigationMenu.Root>
		);
	},
};

export const WithIcons: Story = {
	render: function Render() {
		return (
			<NavigationMenu.Root aria-label="Editor">
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							href="#dashboard"
							prefix={ <Icon icon={ dashboard } /> }
						>
							Dashboard
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							href="#posts"
							active
							prefix={ <Icon icon={ pin } /> }
						>
							Posts
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item value="appearance">
						<NavigationMenu.Trigger
							prefix={ <Icon icon={ brush } /> }
						>
							Appearance
						</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<AppearanceLinks />
						</NavigationMenu.Content>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							href="#settings"
							prefix={ <Icon icon={ settings } /> }
						>
							Settings
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<DefaultPopup arrow />
			</NavigationMenu.Root>
		);
	},
};

/**
 * A suffix such as a count describes the item, so it is announced after the
 * label. Add visually hidden text when the number alone needs context.
 */
export const WithCounts: Story = {
	render: function Render() {
		return (
			<NavigationMenu.Root aria-label="Editor">
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="#posts">
							Posts
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							href="#comments"
							active
							suffix={
								<>
									3
									<VisuallyHidden>
										{ ' ' }
										comments awaiting moderation
									</VisuallyHidden>
								</>
							}
						>
							Comments
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="#pages">
							Pages
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
			</NavigationMenu.Root>
		);
	},
};

/**
 * A vertical menu opens its flyouts to the side. Mark a trigger `active` when
 * its flyout contains the current page, so the section stays marked while the
 * flyout is closed.
 */
export const Vertical: Story = {
	render: function Render() {
		return (
			<NavigationMenu.Root aria-label="Design" orientation="vertical">
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							href="#navigation"
							prefix={ <Icon icon={ navigation } /> }
						>
							Navigation
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							href="#styles"
							prefix={ <Icon icon={ styles } /> }
						>
							Styles
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							href="#pages"
							prefix={ <Icon icon={ pages } /> }
							suffix={
								<>
									7<VisuallyHidden> pages</VisuallyHidden>
								</>
							}
						>
							Pages
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item value="templates">
						<NavigationMenu.Trigger
							active
							prefix={ <Icon icon={ layout } /> }
							suffix={
								<>
									12
									<VisuallyHidden> templates</VisuallyHidden>
								</>
							}
						>
							Templates
						</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<NavigationMenu.Root orientation="vertical">
								<NavigationMenu.List>
									<NavigationMenu.Item>
										<NavigationMenu.Link href="#single">
											Single
										</NavigationMenu.Link>
									</NavigationMenu.Item>
									<NavigationMenu.Item>
										<NavigationMenu.Link
											href="#archive"
											active
										>
											Archive
										</NavigationMenu.Link>
									</NavigationMenu.Item>
									<NavigationMenu.Item>
										<NavigationMenu.Link href="#404">
											404
										</NavigationMenu.Link>
									</NavigationMenu.Item>
								</NavigationMenu.List>
							</NavigationMenu.Root>
						</NavigationMenu.Content>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<DefaultPopup arrow />
			</NavigationMenu.Root>
		);
	},
};

export const SwitchingFlyouts: Story = {
	render: function Render() {
		return (
			<NavigationMenu.Root aria-label="Editor">
				<NavigationMenu.List>
					<NavigationMenu.Item value="appearance">
						<NavigationMenu.Trigger>
							Appearance
						</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<AppearanceLinks />
						</NavigationMenu.Content>
					</NavigationMenu.Item>
					<NavigationMenu.Item value="help">
						<NavigationMenu.Trigger>Help</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<NavigationMenu.Root orientation="vertical">
								<NavigationMenu.List>
									<NavigationMenu.Item>
										<NavigationMenu.Link
											href="#documentation"
											closeOnClick
										>
											Documentation
										</NavigationMenu.Link>
									</NavigationMenu.Item>
								</NavigationMenu.List>
							</NavigationMenu.Root>
						</NavigationMenu.Content>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<DefaultPopup />
			</NavigationMenu.Root>
		);
	},
};

function TwoLevelNavigation() {
	return (
		<NavigationMenu.Root aria-label="Editor">
			<NavigationMenu.List>
				<NavigationMenu.Item value="appearance">
					<NavigationMenu.Trigger>Appearance</NavigationMenu.Trigger>
					<NavigationMenu.Content>
						<NavigationMenu.Root orientation="vertical">
							<NavigationMenu.List>
								<NavigationMenu.Item>
									<NavigationMenu.Link href="#themes">
										Themes
									</NavigationMenu.Link>
								</NavigationMenu.Item>
								<NavigationMenu.Item value="design">
									<NavigationMenu.Trigger>
										Design
									</NavigationMenu.Trigger>
									<NavigationMenu.Content>
										<AppearanceLinks />
									</NavigationMenu.Content>
								</NavigationMenu.Item>
							</NavigationMenu.List>
							<DefaultPopup arrow />
						</NavigationMenu.Root>
					</NavigationMenu.Content>
				</NavigationMenu.Item>
			</NavigationMenu.List>
			<DefaultPopup arrow />
		</NavigationMenu.Root>
	);
}

export const TwoLevelNestedFlyout: Story = {
	render: function Render() {
		return <TwoLevelNavigation />;
	},
};

export const ControlledRoot: Story = {
	render: function Render() {
		const [ value, setValue ] = useState< string | null >( null );

		return (
			<NavigationMenu.Root
				aria-label="Editor"
				value={ value }
				onValueChange={ setValue }
			>
				<NavigationMenu.List>
					<NavigationMenu.Item value="appearance">
						<NavigationMenu.Trigger>
							Appearance
						</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<AppearanceLinks />
						</NavigationMenu.Content>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<DefaultPopup />
			</NavigationMenu.Root>
		);
	},
};

export const CustomPositioning: Story = {
	render: function Render() {
		return (
			<NavigationMenu.Root aria-label="Editor">
				<NavigationMenu.List>
					<NavigationMenu.Item value="appearance">
						<NavigationMenu.Trigger>
							Appearance
						</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<AppearanceLinks />
						</NavigationMenu.Content>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<NavigationMenu.Popup
					positioner={
						<NavigationMenu.Positioner
							side="top"
							align="center"
							sideOffset={ 12 }
						/>
					}
				>
					<NavigationMenu.Arrow />
					<NavigationMenu.Viewport />
				</NavigationMenu.Popup>
			</NavigationMenu.Root>
		);
	},
};

export const LongContentAndOverflow: Story = {
	render: function Render() {
		return (
			<div style={ { maxWidth: '320px' } }>
				<NavigationMenu.Root aria-label="Editor">
					<NavigationMenu.List>
						{ Array.from( { length: 8 }, ( _, index ) => (
							<NavigationMenu.Item key={ index }>
								<NavigationMenu.Link
									href={ `#page-${ index }` }
								>
									{ index === 3
										? 'A deliberately long translated navigation destination'
										: `Destination ${ index + 1 }` }
								</NavigationMenu.Link>
							</NavigationMenu.Item>
						) ) }
					</NavigationMenu.List>
				</NavigationMenu.Root>
			</div>
		);
	},
};

export const TallFlyoutContent: Story = {
	render: function Render() {
		return (
			<NavigationMenu.Root aria-label="Editor">
				<NavigationMenu.List>
					<NavigationMenu.Item value="destinations">
						<NavigationMenu.Trigger>
							Destinations
						</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<NavigationMenu.Root orientation="vertical">
								<NavigationMenu.List>
									{ Array.from(
										{ length: 20 },
										( _, index ) => (
											<NavigationMenu.Item key={ index }>
												<NavigationMenu.Link
													href={ `#destination-${ index }` }
													closeOnClick
												>
													{ index === 3
														? 'A deliberately long translated navigation destination'
														: `Destination ${ index + 1 }` }
												</NavigationMenu.Link>
											</NavigationMenu.Item>
										)
									) }
								</NavigationMenu.List>
							</NavigationMenu.Root>
						</NavigationMenu.Content>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<DefaultPopup />
			</NavigationMenu.Root>
		);
	},
};
