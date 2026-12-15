# Extended Analytical Tools (`PLANNED`)

- **Status**: `PLANNED` (stub only — no computation or UI implemented)
- **Purpose**: Future suite of extended analytical and comparative geometry tools.

## Intended Directions

- Extended multi-series plotting of geometric invariants over $(u, v)$ and parameter sweeps.
- Dependency analysis (sensitivity of area, bending energy, Jacobian, and curvatures to $R, W, s_x, s_y, s_z$).
- Detailed multi-configuration geometric comparison beyond two-state summary deltas.
- Numerical search for local extrema of $K$, $|H|$, $k_1, k_2$, and Jacobian $J$.
- Investigation of curvature variation along curves, boundaries, and regions.

## Open Questions (Unresolved Before Design)

1. Which parameter-sweep and multi-curve comparison workflows provide the highest research value without cluttering the three-zone console?
2. What numerical tolerances and refinement criteria should govern local extrema search near singular or critical $W = 2R, 4R$ boundaries?
3. Should heavy parameter-sweep calculations run synchronously or asynchronously (e.g., Web Workers) to keep 3D interaction responsive?
