import clsx from 'clsx';
import type { ComponentProps } from 'react';
import { ThemeProvider } from '@wordpress/theme';
import { Tabs } from '@wordpress/ui';

/**
 * A tab list on a track, for the tabs that switch between a panel's
 * sections. The track spans its container and the tabs share its width. The
 * selected tab is a raised, outlined surface that slides along the track,
 * with an emphasized label.
 *
 * @param props           The props of the tab list.
 * @param props.className A class name for the list.
 */
export default function TrackTabList( {
	className,
	...props
}: ComponentProps< typeof Tabs.List > ) {
	return (
		// The track and its tabs are rounded, whatever the corners of the
		// editor around them are.
		<ThemeProvider cornerRadius="moderate">
			<Tabs.List
				className={ clsx( 'editor-track-tab-list', className ) }
				activateOnFocus={ false }
				{ ...props }
			/>
		</ThemeProvider>
	);
}
