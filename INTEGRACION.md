# Integración de RoomiGo

El frontend Angular permanece en la raíz y el backend Spring Boot está en `api/`.
El backend procede del commit `62fd8ec` de `RoiFrontend/RoomiGo-Backend`;
el frontend parte de `6b8d032` de `RoiFrontend/RoomiGo-Frontend`, con las
actualizaciones locales de avisos y la eliminación de dos archivos obsoletos.

El frontend conserva su configuración de Vercel, incluido el proxy al servicio
`roomigo-backend-3kc2.onrender.com`. El servicio existente de Render sigue
vinculado a su repositorio anterior: añadir `api/` aquí no cambia esa conexión.
Para conectar Render a este repositorio en el futuro, configurar `api` como
directorio raíz del servicio y verificar sus variables de entorno y migraciones.
No se incluye ningún archivo `.env`; utilizar `api/.env.example` como referencia.
