# Mathematical Foundation

The Möbius Geometry Stand implements rigorous differential geometry for non-orientable surfaces.

## 1. Parametrization
The generalized Möbius strip with radius $R$, width $W$, and twist index $n$ is defined by:
$$\begin{aligned}
x(u, v) &= \left( R + v \cos\left(\frac{n u}{2}\right) \right) \cos(u) \\
y(u, v) &= \left( R + v \cos\left(\frac{n u}{2}\right) \right) \sin(u) \\
z(u, v) &= \v \sin\left(\frac{n u}{2}\right)
\end{aligned}$$
where $u \in [0, 2\pi]$ (or $4\pi$ for double-turn), $v \in [-W/2, W/2]$.

## 2. Fundamental Forms
- **First Fundamental Form ($I = E du^2 + 2F dudv + G dv^2$)**:
  $E = X_u \cdot X_u$, $F = X_u \cdot X_v$, $G = X_v \cdot X_v$.
- **Second Fundamental Form ($II = L du^2 + 2M dudv + N dv^2$)**:
  $L = X_{uu} \cdot N$, $M = X_{uv} \cdot N$, $N = X_{vv} \cdot N$, where $N$ is the unit normal vector.
- **Curvatures**:
  - Gaussian curvature $K = \frac{LN - M^2}{EG - F^2}$.
  - Mean curvature $H = \frac{EN - 2FM + GL}{2(EG - F^2)}$.
