# Backend en Java (Fase 2)

Todavía no hay código. Esta es la estructura propuesta, que refleja los servicios del frontend:

```
cl.codequest
  auth/        authService.js        sesión, roles, recuperación de contraseña
  ejercicio/   ejercicioService.js   ontología y banco de ejercicios
  test/        testService.js        sesiones evaluativas y entregas
  documento/   documentoService.js   archivos y biblioteca
  estudiante/  estudianteService.js  intentos, Elo, métricas y ranking
  ejecucion/   verificador.js        ejecución aislada de Python
  ia/          iaService.js          GeneradorEjercicios (#1) y Retroalimentador (#2)
```

Dentro de cada paquete: controlador, servicio, repositorio y DTO. Define los dos modelos de IA como interfaces, para poder cambiar de proveedor sin tocar el resto.

El contrato está en [`docs/api.md`](../docs/api.md). Para conectar: implementa las rutas, sirve `frontend/` desde el mismo origen y cambia `MODO` a `'api'` en `frontend/js/config.js`.
