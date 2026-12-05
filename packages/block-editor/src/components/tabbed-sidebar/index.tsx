import { Button } from '@wordpress/components';
import { forwardRef, useState } from '@wordpress/element';
import { closeSmall } from '@wordpress/icons';
import { Tabs } from '@wordpress/ui';
import type { ForwardedRef } from 'react';
import type { TabbedSidebarProps } from './types';

/**
 * A component that creates a tabbed sidebar with a close button.
 *
 * @see https://github.com/WordPress/gutenberg/blob/HEAD/packages/block-editor/src/components/tabbed-sidebar/README.md
 *
 * @example
 * ```jsx
 * function MyTabbedSidebar() {
 *   return (
 *     <TabbedSidebar
 *       tabs={ [
 *         {
 *           name: 'tab1',
 *           title: 'Settings',
 *           panel: <PanelContents />,
 *         }
 *       ] }
 *       onClose={ () => {} }
 *       onSelect={ () => {} }
 *       defaultTabId="tab1"
 *       selectedTab="tab1"
 *       closeButtonLabel="Close sidebar"
 *     />
 *   );
 * }
 * ```
 *
 * @param props                     Component props.
 * @param props.defaultTabId        The ID of the tab to be selected by default when the component renders.
 * @param props.onClose             Function called when the close button is clicked.
 * @param props.onSelect            Function called when a tab is selected. Receives the selected tab's ID as an argument.
 * @param props.selectedTab         The ID of the currently selected tab.
 * @param props.tabs                Array of tab objects. Each tab should have: name (string), title (string),
 *                                  panel (React.Node), and optionally panelRef (React.Ref).
 * @param props.closeButtonLabel    Accessibility label for the close button.
 * @param props.closeButtonShortcut The keyboard shortcut that also closes the sidebar, shown in the close button's tooltip.
 * @param ref                       Forward ref to the tabs list element.
 * @return The tabbed sidebar component.
 */
function TabbedSidebar(
	{
		defaultTabId,
		onClose,
		onSelect,
		selectedTab,
		tabs,
		closeButtonLabel,
		closeButtonShortcut,
	}: TabbedSidebarProps,
	ref: ForwardedRef< HTMLDivElement >
) {
	// The tabs are always controlled, so a panel's contents render only while
	// its tab is selected, whether or not `selectedTab` is given.
	const [ uncontrolledTab, setUncontrolledTab ] = useState(
		defaultTabId ?? tabs[ 0 ]?.name
	);
	const activeTab = selectedTab ?? uncontrolledTab;

	return (
		<Tabs.Root
			className="block-editor-tabbed-sidebar"
			value={ activeTab }
			onValueChange={ ( value ) => {
				const tabId = String( value );
				setUncontrolledTab( tabId );
				onSelect( tabId );
			} }
		>
			<div className="block-editor-tabbed-sidebar__tablist-and-close-button">
				<Button
					className="block-editor-tabbed-sidebar__close-button"
					icon={ closeSmall }
					label={ closeButtonLabel }
					shortcut={ closeButtonShortcut }
					onClick={ () => onClose() }
					size="compact"
				/>

				<Tabs.List
					className="block-editor-tabbed-sidebar__tablist"
					activateOnFocus={ false }
					ref={ ref }
				>
					{ tabs.map( ( tab ) => (
						<Tabs.Tab
							key={ tab.name }
							value={ tab.name }
							className="block-editor-tabbed-sidebar__tab"
						>
							{ tab.title }
						</Tabs.Tab>
					) ) }
				</Tabs.List>
			</div>
			{ tabs.map( ( tab ) => (
				<Tabs.Panel
					key={ tab.name }
					value={ tab.name }
					// Keep every panel in the DOM, as the inserter and the list
					// view hold refs to them, and render only the selected one.
					keepMounted
					tabIndex={ -1 }
					className="block-editor-tabbed-sidebar__tabpanel"
					ref={ tab.panelRef }
				>
					{ activeTab === tab.name && tab.panel }
				</Tabs.Panel>
			) ) }
		</Tabs.Root>
	);
}

export default forwardRef( TabbedSidebar );
