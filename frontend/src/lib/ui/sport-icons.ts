// Approved line icons on a 24x24 grid; `ride` is the road bike. Inner SVG markup per sport key.
export const SPORT_ICONS: Record<string, string> = {
	run: '<circle cx="15" cy="4" r="1.8"/><path d="M14 7.5L11 12.5l3 3-1 5.5M11 12.5L8 16H4M14 7.5l3.5 3H20M14 7.5L10 8.5 8 11"/>',
	trail_run:
		'<circle cx="15" cy="3" r="1.6"/><path d="M14 6L11.5 10.5l2.5 2.5-.8 4M11.5 10.5L9 13.5H6M14 6l3 2.5h2.5M14 6l-3.5 1L9 9"/><path d="M2 21l4-3 3 2 4-3.5 3 2.5 3-2 3 2"/>',
	orienteering:
		'<path d="M5 4h14v14H5z"/><path d="M5 4l14 14H5z" fill="currentColor" fill-opacity=".9"/><path d="M12 18v4"/>',
	ride: '<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5L9 9h7l2.5 7.5M9 9l3.5 7.5L16 9M7.5 6.5h3M16 9l.8-3h2.2"/>',
	mtb_ride:
		'<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M5.5 17.5L9 11h6.5l3 6.5M9 11l3.5 6.5 3-6.5M7.5 9h3M15.5 11l1-2.5"/><path d="M2 6l3-3.5 2.5 2.5L10 2.5 13 6"/>',
	gravel_ride:
		'<circle cx="5.5" cy="15" r="3.5"/><circle cx="18.5" cy="15" r="3.5"/><path d="M5.5 15L9 7.5h7l2.5 7.5M9 7.5l3.5 7.5L16 7.5M7.5 5h3M16 7.5l.8-3h2.2"/><path d="M3 21.5h.01M7.5 21.5h.01M12 21.5h.01M16.5 21.5h.01M21 21.5h.01" stroke-width="2.4"/>',
	indoor_ride:
		'<circle cx="5.5" cy="13.5" r="3.5"/><circle cx="18.5" cy="13.5" r="3.5"/><path d="M5.5 13.5L9 6h7l2.5 7.5M9 6l3.5 7.5L16 6M7.5 3.5h3M16 6l.8-3h2.2"/><path d="M18.5 13.5L15 21h7zM3 21h19"/>',
	swim: '<circle cx="17" cy="7" r="1.8"/><path d="M3 12.5l5.5-4 3.5 3 3-1.5"/><path d="M2 16.5c2-1.5 3.5-1.5 5 0s3.5 1.5 5 0 3.5-1.5 5 0 3 1.5 5 0M2 20.5c2-1.5 3.5-1.5 5 0s3.5 1.5 5 0 3.5-1.5 5 0 3 1.5 5 0"/>',
	strength: '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>',
	yoga: '<circle cx="12" cy="4" r="1.8"/><path d="M12 7v6M12 9l-5 3.5M12 9l5 3.5M4.5 18.5c3-2.5 12-2.5 15 0M7 16.5l5 3 5-3"/>',
	mobility:
		'<circle cx="16" cy="4" r="1.8"/><path d="M15 7.5L12 13M12 13L6 16.5 3.5 21M12 13l5 3v5M14 9l5 2.5"/>',
	padel:
		'<path d="M14.5 2.5a6 6 0 016 6c0 3.3-2.7 6-6 6a6 6 0 01-6-6 6 6 0 016-6z"/><path d="M10.2 12.8L4 19M3 18l3 3"/><path d="M12.5 7h.01M16.5 7h.01M14.5 9.5h.01M12.5 11h.01M16.5 11h.01" stroke-width="2.2"/>',
	ice_skating:
		'<circle cx="13" cy="3.5" r="1.8"/><path d="M12 7.5L10 13l3 2-1.5 4.5M10 13L7 11M13 9.5l3.5 2"/><path d="M3 21h18M5 18.5l2.5 2.5M15 18.5l2.5 2.5"/>',
	nordic_ski:
		'<circle cx="13" cy="5" r="1.8"/><path d="M3 18l17-4.5M5 21.5l17-4.5M8 9l-2.5 9.5M15 3.5l-2.5 9"/>',
	disc_golf: '<path d="M5 5h14M8 5l2 7M12 5v7M16 5l-2 7M5.5 12h13l-2 4h-9zM12 16v5M9 21h6"/>',
	other:
		'<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M10 2.5h4M12 2.5V6M18.5 6.5l1.5-1.5"/>'
};
