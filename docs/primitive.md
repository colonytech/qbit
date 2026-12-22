# qbit mark primitive

the qbit mark is drawn exactly in arcs and straight cuts from the mathematics of the repository.

## construction

coordinates in this section use the gaussian lattice, with one unit equal to `377/3 = 125.667`.

- the two circles have radius 1 and centres `1` and `i`, so `|1 - i|² = 2 = 1² + 1²` and they meet at a right angle
- they meet at `0` and `1 + i`; with equal radii the common chord between those points lies on their radical axis, so each half-lens beyond the chord lies inside the other disc
- the cut follows the chord with the 29-unit stroke of pbit, so each piece is one disc bounded by one arc and one straight cut parallel to the chord at `29/2`
- the ink spans `[-1, 2]` on both axes, three units, so the ink box is 377 square
- reflection across the chord fixes the origin and exchanges the two circles

## readings

- for `q = (p + 2f - k) mod 4` the uncut rims carry the points `1 + i^q` and `i(1 - i^q)`, and a quarter of each squared distance from the origin, in lattice units, gives the even and odd parity probabilities
- two added quarter turns move `q` by 2 and swap the two probabilities
- the linked pair of the readme reads in the figure: two registers on their own circles, joined along one chord

## frame

- viewbox `0 0 512 512`, one `<path id="mark">` with `fill-rule="evenodd"`, fill `#000000` in `assets/mark.svg` and `#ffffff` in `assets/mark-dark.svg`
- ink box `377 x 377`, centred on `(256, 256)`
- 2 closed subpaths in lowercase relative commands

## checks

- resvg renders the mark at 512, 64 and 32 px on `#ffffff` and `#000000`
- evenodd and nonzero renders match pixel for pixel
- the dark file differs from the light file in its fill value alone
