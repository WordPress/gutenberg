/**
 * Given a node name string for a heading node, returns its numeric level.
 *
 * @param nodeName Heading node name.
 *
 * @return Heading level.
 */
export function getLevelFromHeadingNodeName( nodeName: string ): number {
	return Number( nodeName.substr( 1 ) );
}
