const getValueFromId =
	( id: string ) =>
	( { item }: { item: any } ) => {
		const path = id.split( '.' );
		let value = item;
		for ( const segment of path ) {
			if (
				value === null ||
				value === undefined ||
				! Object.prototype.hasOwnProperty.call( value, segment )
			) {
				return undefined;
			}
			value = value[ segment ];
		}

		return value;
	};

export default getValueFromId;
