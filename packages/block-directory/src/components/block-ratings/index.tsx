import Stars from './stars';
import type { BlockRatingsProps } from './types';

export const BlockRatings = ( { rating }: BlockRatingsProps ) => (
	<span className="block-directory-block-ratings">
		<Stars rating={ rating } />
	</span>
);

export default BlockRatings;
