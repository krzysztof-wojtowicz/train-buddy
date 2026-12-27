// Every condition text of backend domain/weather.py and its icon; a test keeps them in step.
export const WEATHER_ICONS = {
	Clear: 'clear',
	'Partly cloudy': 'partly',
	Overcast: 'overcast',
	Fog: 'fog',
	Drizzle: 'drizzle',
	Rain: 'rain',
	'Rain showers': 'rain',
	Snow: 'snow',
	'Snow showers': 'snow',
	Thunderstorm: 'thunder'
} as const;

export const weatherIcon = (condition: string) =>
	(WEATHER_ICONS as Partial<Record<string, (typeof WEATHER_ICONS)[keyof typeof WEATHER_ICONS]>>)[
		condition
	];
