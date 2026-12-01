export type TabPanelAttributes = {
	label: string;
	metadata?: {
		name?: string;
	};
};

export interface TabPanelControlsProps {
	tabsClientId: string | null;
	blockIndex: number;
	isDefaultTab: boolean;
}
