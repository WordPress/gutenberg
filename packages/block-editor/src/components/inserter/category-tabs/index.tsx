import { usePrevious, useReducedMotion } from '@wordpress/compose';
import {
	privateApis as componentsPrivateApis,
	__unstableMotion as motion,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { isRTL } from '@wordpress/i18n';
import { unlock } from '../../../lock-unlock';
import type { CategoryTabsProps, InserterTabCategory } from '../types';

const { Tabs: WCTabs } = unlock( componentsPrivateApis );

function CategoryTabs< T extends InserterTabCategory >( {
	categories,
	selectedCategory,
	onSelectCategory,
	children,
}: CategoryTabsProps< T > ) {
	// Copied from InterfaceSkeleton.
	const ANIMATION_DURATION = 0.25;
	const disableMotion = useReducedMotion();
	const defaultTransition = {
		type: 'tween',
		duration: disableMotion ? 0 : ANIMATION_DURATION,
		ease: [ 0.6, 0, 0.4, 1 ],
	};

	const previousSelectedCategory = usePrevious( selectedCategory );

	const selectedTabId = selectedCategory ? selectedCategory.name : null;
	const [ activeTabId, setActiveId ] = useState< string | undefined >();
	const firstTabId = categories?.[ 0 ]?.name;

	// If there is no active tab, make the first tab the active tab, so that
	// when focus is moved to the tablist, the first tab will be focused
	// despite not being selected
	if ( selectedTabId === null && ! activeTabId && firstTabId ) {
		setActiveId( firstTabId );
	}

	return (
		<WCTabs
			selectOnMove={ false }
			selectedTabId={ selectedTabId }
			orientation="vertical"
			onSelect={ ( categoryId: string ) => {
				// Pass the full category object
				onSelectCategory(
					categories.find(
						( category ) => category.name === categoryId
					)
				);
			} }
			activeTabId={ activeTabId }
			onActiveTabIdChange={ setActiveId }
		>
			<WCTabs.TabList
				variant="minimal"
				className="block-editor-inserter__category-tablist"
			>
				{ categories.map( ( category ) => (
					<WCTabs.Tab
						key={ category.name }
						tabId={ category.name }
						aria-current={
							category === selectedCategory ? 'true' : undefined
						}
					>
						{ category.label }
					</WCTabs.Tab>
				) ) }
			</WCTabs.TabList>
			{ categories.map( ( category ) => (
				<WCTabs.TabPanel
					key={ category.name }
					tabId={ category.name }
					focusable={ false }
					className="block-editor-inserter__category-panel-container"
				>
					<motion.div
						className="block-editor-inserter__category-panel"
						initial={
							! previousSelectedCategory ? 'closed' : 'open'
						}
						animate="open"
						// The tab panel stays still and clips the panel at the
						// inserter's edge, so the panel slides out from behind
						// the inserter. Only the transform animates, which
						// doesn't need a repaint on each frame.
						variants={ {
							open: {
								transform: 'translateX( 0 )',
							},
							closed: {
								transform: isRTL()
									? 'translateX( 100% )'
									: 'translateX( -100% )',
							},
						} }
						transition={ defaultTransition }
					>
						{ children }
					</motion.div>
				</WCTabs.TabPanel>
			) ) }
		</WCTabs>
	);
}

export default CategoryTabs;
