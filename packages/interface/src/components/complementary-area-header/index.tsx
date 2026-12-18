import clsx from 'clsx';
import { closeSmall } from '@wordpress/icons';
import ComplementaryAreaToggle from '../complementary-area-toggle';
import type { ComplementaryAreaHeaderProps } from './types';

const ComplementaryAreaHeader = ( {
	children,
	className,
	toggleButtonProps,
	tabList,
}: ComplementaryAreaHeaderProps ) => {
	const toggleButton = (
		<ComplementaryAreaToggle icon={ closeSmall } { ...toggleButtonProps } />
	);
	const header = (
		<div
			className={ clsx(
				'components-panel__header',
				'interface-complementary-area-header',
				className
			) }
			tabIndex={ -1 }
		>
			{ children }
			{ toggleButton }
		</div>
	);

	if ( ! tabList ) {
		return header;
	}

	// Keep the close button out of the tab list's row, so that pressing Tab
	// from a tab moves to its panel, as tabs are expected to.
	return (
		<div className="interface-complementary-area-header__container">
			{ header }
			<div className="interface-complementary-area-header__tab-list">
				{ tabList }
			</div>
		</div>
	);
};

export default ComplementaryAreaHeader;
