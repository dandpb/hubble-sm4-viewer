# Offline sky data

The sky uses [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn, © 2015, distributed under the [BSD 3-Clause license](https://github.com/ofrohn/d3-celestial/blob/master/LICENSE). Retain the full copyright notice, conditions and disclaimer in [LICENSE-d3-celestial.txt](LICENSE-d3-celestial.txt) with redistributions.

## Stars

E. Anderson and C. Francis, [XHIP, An Extended Hipparcos Compilation](https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=V/137D) (2012), via Olaf Frohn’s J2000 GeoJSON conversion. The 5,044 entries from [stars.6.json](https://github.com/ofrohn/d3-celestial/blob/master/data/stars.6.json) reach apparent V magnitude 6.00. One more star, Mira (HIP 10826), comes from [stars.8.json](https://github.com/ofrohn/d3-celestial/blob/master/data/stars.8.json) so its vertex in Cetus has a corresponding star. The catalog magnitude of 6.47 is a reference value for this variable star.

`stars.json` has 5,045 rows in order of increasing magnitude. Each row contains J2000 right ascension in degrees from 0 inclusive to 360 exclusive, declination in degrees, apparent V magnitude and B−V color index. Two missing color indices are null. The positions and photometry are fixed catalog values. They do not model time-dependent proper motion, precession or variability.

## Constellations

The [constellation figures](https://github.com/ofrohn/d3-celestial/blob/master/data/constellations.lines.json) draw on the [IAU constellation charts](https://www.iau.org/public/themes/constellations/), with line changes by Olaf Frohn. These illustrative figures cover all 88 constellations. The two parts of Serpens share one designation.

`lines.json` contains 150 separate polylines and 743 segments. Each vertex is a J2000 right ascension and declination pair in degrees. Follow each path individually and use the short arc across the 0° meridian. Both datasets omit GeoJSON metadata and convert negative longitudes to positive right ascensions.

## Milky Way

`via-lactea.jpg` is the 1024 × 512 Milky Way background from [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/). Credit NASA/Goddard Space Flight Center Scientific Visualization Studio, with Gaia DR2 data from ESA/Gaia/DPAC. The viewer reprojects the equirectangular star background onto the interactive sky and tints it blue. It overlays the bright XHIP stars and the constellation figures separately.

## Checks

The positions of Sirius, Canopus and Vega agree within 0.17 arcseconds with the J2000 values in the IAU Working Group on Star Names [first bulletin](https://www.iau.org/static/science/scientific_bodies/working_groups/280/WGSN_bulletin1.pdf) and [second bulletin](https://www.iau.org/static/science/scientific_bodies/working_groups/280/WGSN_bulletin2.pdf). Of 893 line vertices, 891 exactly match catalog coordinates and the other two lie within 31 arcseconds of their nearest catalog positions.
