// The sources the city page reads, for the Evidence page. Facts here follow phnom-penh/data/SOURCES.md on the
// city branch (commit named in site/data/city.json); change both together. `checked` is the day a person last
// looked at the source for this project. Text for `use` and `limit` is in site/words/*-data.mjs under src.<id>.*
//
// kind: the evidence word numbers from this source carry (site/words: ev.<kind>)

export const SOURCES = [
  { id: 'dhrw', name: 'DHRW daily bulletin', by: 'Ministry of Water Resources and Meteorology of Cambodia · Department of Hydrology and River Works', url: 'https://www.dhrw-cam.org/bulletintbl.php', kinds: ['measured', 'forecast'], checked: '2026-11-30', licence: null, units: 'm on the gauge; mm of rain', coverage: 'Seven gauges on the Mekong, Tonle Sap and Bassac; Chaktomuk is at Phnom Penh' },
  { id: 'openaq', name: 'OpenAQ v3', by: 'OpenAQ; sensors by their own operators', url: 'https://openaq.org/', kinds: ['measured'], checked: '2026-11-28', licence: 'Per sensor provider, passed through in each reply', units: 'µg/m³ of PM2.5', coverage: 'Sensors within 25 km of the city centre that reported in the last 3 hours' },
  { id: 'openmeteo', name: 'Open-Meteo forecast API', by: 'Open-Meteo', url: 'https://open-meteo.com/', kinds: ['calculated'], checked: '2026-11-28', licence: 'Free plan is for non-commercial use', units: '°C, mm, %, km/h', coverage: 'One point at the city centre' },
  { id: 'mapbox', name: 'Mapbox Directions and Isochrone (driving-traffic)', by: 'Mapbox', url: 'https://www.mapbox.com/', kinds: ['calculated'], checked: '2026-11-28', licence: 'Product Terms of 20 Oct 2026: traffic data without a paid order is for internal evaluation; results are not stored', units: 'minutes, km', coverage: 'Roads Mapbox has speeds for' },
  { id: 'mapillary', name: 'Mapillary 360° street photos', by: 'Mapillary contributors, named per photo', url: 'https://www.mapillary.com/', kinds: ['historical'], checked: '2026-11-28', licence: 'CC BY-SA 4.0', units: null, coverage: 'Street corners with a camera marker on the city page; photos of 2023 and 2026' },
  { id: 'osm', name: 'OpenStreetMap', by: 'OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright', kinds: ['measured'], checked: '2026-11-28', licence: 'ODbL 1.0', units: null, coverage: 'Streets, water, traffic lights, bus lines and stops, schools, hospitals, markets' },
  { id: 'overture', name: 'Overture Maps buildings 2026-11-18.0', by: 'Overture Maps Foundation; OpenStreetMap, Google Open Buildings, Microsoft ML Buildings', url: 'https://overturemaps.org/', kinds: ['measured', 'calculated'], checked: '2026-11-27', licence: 'ODbL 1.0 (buildings theme)', units: 'm', coverage: 'Building outlines in the mapped area' },
  { id: 'glo30', name: 'Copernicus GLO-30', by: 'European Space Agency / Copernicus', url: 'https://registry.opendata.aws/copernicus-dem/', kinds: ['satellite'], checked: '2026-11-27', licence: 'Free with attribution', units: 'm, 30 m squares', coverage: 'Ground and surface heights' },
  { id: 'gsw', name: 'JRC Global Surface Water', by: 'European Commission Joint Research Centre', url: 'https://global-surface-water.appspot.com/', kinds: ['satellite'], checked: '2026-11-27', licence: 'Free with attribution', units: 'share of clear views with water, 1984–2021', coverage: '30 m squares' },
  { id: 'imerg', name: 'NASA GPM IMERG rain estimate, through GIBS', by: 'NASA Global Imagery Browse Services', url: 'https://nasa-gibs.github.io/gibs-api-docs/', kinds: ['satellite'], checked: '2026-11-30', licence: 'NASA asks for the credit shown under the picture; the service lists no fee or access limit', units: 'rain rate as a colour scale', coverage: 'Cambodia and its neighbours, 7.5–15.5° N, 99.5–110.5° E' },
  { id: 'himawari', name: 'Himawari-9 infrared cloud pictures, through GIBS', by: 'Japan Meteorological Agency satellite; served by NASA Global Imagery Browse Services', url: 'https://nasa-gibs.github.io/gibs-api-docs/', kinds: ['satellite'], checked: '2026-11-30', licence: 'NASA asks for the credit shown under the picture; the service lists no fee or access limit', units: 'cloud-top temperature as a grey and colour scale', coverage: 'Cambodia and its neighbours, 7.5–15.5° N, 99.5–110.5° E' },
  { id: 'hrsl', name: 'High Resolution Population Density Maps, Cambodia 2020', by: 'Meta (Facebook Connectivity Lab) and CIESIN', url: 'https://dataforgood.facebook.com/dfg/docs/methodology-high-resolution-population-density-maps', kinds: ['calculated'], checked: '2026-11-28', licence: 'CC BY 4.0', units: 'people per grid cell', coverage: 'The mapped area' },
  { id: 'commons', name: 'Wikimedia Commons photos', by: 'Photographers named per photo', url: 'https://commons.wikimedia.org/', kinds: ['historical'], checked: '2026-11-27', licence: 'Per photo, shown with it', units: null, coverage: 'Named places on the city page' },
  { id: 'naturalearth', name: 'Natural Earth rivers and lake centrelines', by: 'Natural Earth', url: 'https://www.naturalearthdata.com/', kinds: ['measured'], checked: '2026-11-30', licence: 'Public domain', units: null, coverage: 'The Mekong and the Tonle Sap as lines on the region view' },
];

// looked at and not used; text under notused.<id> in the words files
export const NOT_USED = [
  { id: 'mrc', name: 'MRC near-real-time monitoring', url: 'https://monitoring.mrcmekong.org/', checked: '2026-11-30' },
  { id: 'riverwatch', name: 'RiverWatch', url: 'https://riverwatch.onemekong.org/', checked: '2026-11-30' },
  { id: 'iqair', name: 'IQAir and Airleaf pages', url: null, checked: '2026-11-30' },
];

// What was wrong on a public page and when it was put right. Text under corr.<id>.* in the words files.
export const CORRECTIONS = [
  { id: 'llms', date: '2026-11-30', page: 'llms.txt, sitemap.xml' },
  { id: 'names', date: '2026-11-30', page: 'llms.txt' },
  { id: 'requests', date: '2026-11-30', page: 'llms.txt, share description' },
  { id: 'cutoff', date: '2026-11-27', page: 'phnom-penh/' },
  { id: 'missing', date: '2026-11-27', page: 'phnom-penh/' },
];
