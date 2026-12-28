export type TabPanelAttributes = {
	label: string;
	isDefault?: boolean;
	metadata?: {
		name?: string;
	};
};

export interface TabPanelControlsProps {
	clientId: string;
	tabsClientId: string | null;
	blockIndex: number;
	isDefaultTab: boolean;
}
