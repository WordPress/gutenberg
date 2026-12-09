export type TabsAttributes = {
	activeTabIndex: number;
	editorActiveTabIndex?: number;
	tabPlacement?: 'above' | 'beside';
	style?: {
		spacing?: {
			blockGap?: string | number | { top?: string | number };
		};
	};
};

export type TabListOrientation = 'horizontal' | 'vertical';

export interface TabToolbarControlsProps {
	tabsClientId: string | null;
}

export interface TabActions {
	insertTab: ( atIndex?: number ) => void;
	removeTab: ( atIndex?: number ) => void;
	moveTab: ( direction: number ) => void;
}

export interface TabsStoreContext {
	tabsId: string;
	activeTabIndex: number;
	orientation: TabListOrientation;
}

export interface TabsStoreState {
	tabsList: string[];
	tabIndex: number | null;
	isActiveTab: boolean;
	isHidden: string | null;
	tabIndexAttribute: number;
	[ key: string ]: string | string[] | number | boolean | null;
}

export interface TabsStore {
	state: TabsStoreState;
	actions: {
		handleTabKeyDown: ( event: KeyboardEvent ) => void;
		handleTabClick: ( event: MouseEvent ) => void;
		handleBeforeMatch: () => void;
		moveFocus: ( tabIndex: number ) => void;
		setActiveTab: ( tabIndex: number, scrollToTab?: boolean ) => void;
	};
	callbacks: {
		activateTabByHash: () => void;
		observeTabListOrientation: () => ( () => void ) | undefined;
	};
}
