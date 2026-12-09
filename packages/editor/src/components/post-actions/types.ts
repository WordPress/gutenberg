export type OnActionPerformed< Item = any > = (
	actionId: string,
	items: Item[]
) => void;
