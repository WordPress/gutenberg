import type { TabListOrientation } from './types';

export default function observeTabListOrientation(
	tabList: HTMLElement,
	onChange: ( orientation: TabListOrientation ) => void
) {
	const tabs = tabList.parentElement;
	const view = tabList.ownerDocument.defaultView;
	if ( ! tabs || ! view ) {
		return;
	}

	// Use the displayed layout so the keys and screen readers follow the CSS.
	const updateOrientation = () => {
		const { flexDirection } = view.getComputedStyle( tabList );
		onChange( flexDirection === 'column' ? 'vertical' : 'horizontal' );
	};
	updateOrientation();

	if ( ! view.ResizeObserver ) {
		return;
	}
	const observer = new view.ResizeObserver( updateOrientation );
	observer.observe( tabs );
	return () => observer.disconnect();
}
