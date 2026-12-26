export type PlateDescription = {
	name: string;
	address: string;
};

export function describePlate(file: string): PlateDescription {
	const filename = file.split('/').pop() ?? '';
	const basename = filename.replace(/\.svelte$/, '');
	const words = basename
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
		.replace(/([A-Za-z])([0-9])/g, '$1 $2')
		.replace(/([0-9])([A-Za-z])/g, '$1 $2')
		.replace(/[-_]+/g, ' ')
		.trim()
		.replace(/\s+/g, ' ');
	const name = words ? words[0].toUpperCase() + words.slice(1).toLowerCase() : '';
	const address = words
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');

	return { name, address };
}
