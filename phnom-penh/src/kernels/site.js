// Where the sun is read and which clock the day follows. Phnom Penh's values are the defaults; a city page sets its own
// (src/touch/city.js reads the city pack). Functions read these when they are called, so a city page that sets them
// before first use changes every default at once.
export const site = { lat: 11.5627, lon: 104.9349, offsetMin: 420 };
export const setSite = o => Object.assign(site, o);
