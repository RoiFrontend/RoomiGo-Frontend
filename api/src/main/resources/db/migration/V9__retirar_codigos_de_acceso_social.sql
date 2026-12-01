-- V9: el acceso con Google ya no usa códigos por correo.
--
-- verification_codes guardaba el código de 6 dígitos del antiguo flujo /auth/social/*, que además
-- devolvía el código en la respuesta (devCode) y estaba desactivado. El acceso con Google ahora
-- verifica el ID token firmado por Google (POST /api/v1/auth/google), así que la tabla sobra.
-- La recuperación de contraseña usa su propia tabla (password_reset_codes, V8).
DROP TABLE IF EXISTS public.verification_codes;
