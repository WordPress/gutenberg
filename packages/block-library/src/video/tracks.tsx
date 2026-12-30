import type { TracksProps } from './types';

export default function Tracks( { tracks = [] }: TracksProps ) {
	return tracks.map( ( track ) => {
		const { id, ...trackAttrs } = track;
		return <track key={ id ?? trackAttrs.src } { ...trackAttrs } />;
	} );
}
