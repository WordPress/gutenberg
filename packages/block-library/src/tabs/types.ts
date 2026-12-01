export type TabsAttributes = {
	activeTabIndex: number;
	editorActiveTabIndex?: number;
};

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
}

export interface TabsStoreState {
	tabsList: string[];
	tabIndex: number | null;
	isActiveTab: boolean;
	isHidden: string | null;
	tabIndexAttribute: number;
	[ key: string ]: string | string[] | number | boolean | null;
}
