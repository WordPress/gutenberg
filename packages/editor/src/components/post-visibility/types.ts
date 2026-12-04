import type { ReactNode } from 'react';
import type { PostRecord } from '../../store/types';

export interface PostVisibilityCheckProps {
	render: ( props: {
		canEdit: NonNullable< PostRecord[ '_links' ] >[ string ] | false;
	} ) => ReactNode;
}
