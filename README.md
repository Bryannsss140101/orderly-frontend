# Ordearly Web

Punto de venta para restaurantes, en computadora, tablet y celular. React 19, TypeScript y Vite; usa el servidor de `Orderly-backend`.

## Desarrollo

1. Inicia el servidor.
2. Copia `.env.example` a `.env` y ajusta `VITE_API_URL` si no usa `http://localhost:8081`.
3. `npm install` y `npm run dev`.

Antes de publicar: `npm run lint` y `npm run build`.

## Carpetas

- `src/features/`: una carpeta por pantalla (mesas y pedidos, cocina, caja, reportes, productos, usuarios, locales, negocios, acceso).
- `src/api/` y `src/types/`: llamadas al servidor y sus datos.
- `src/context/`: sesión y turno de caja. `src/components/`: piezas comunes. `src/lib/`: formatos y cálculos.
- `src/index.css`: todo el diseño. Primero lo general, luego tablet y celular, y al final computadora con mouse y celular compacto.

`src/api/`, `src/types/` y `src/lib/reporte.ts` siguen el mismo contrato que `Orderly-frontend-mobile`; cámbialos en ambos.

## Publicación

Cada cambio en `main` se publica solo en Vercel, que necesita `VITE_API_URL` con la dirección del servidor. Si un cambio usa algo nuevo del servidor, publica primero el servidor.
