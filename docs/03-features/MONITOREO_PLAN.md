# Estado del sistema 2: uso, errores, control y diagnóstico (plan, 2026-11-28)

Estado: **plan**. Nada implementado.

Pedido del 2026-11-28: ampliar la pantalla de estado de los servidores con estadísticas de uso,
tasas de error y un sistema de control y diagnóstico útil para vigilar la app.

## 0. Lo que hay hoy y la restricción que manda

`/app/sistema` (`SystemPage.tsx`, permiso `audit.read`) muestra:

- Pruebas de Neon, la API de Supabase y la base de Supabase, con su latencia.
- Versión de la API y hora de encendido de la instancia.
- Latencia p50, p95 y máximo, con un problema: la mide `RequestStats`, en memoria y de **la
  instancia que contestó** (las últimas 300 peticiones). En Vercel cada instancia vive minutos, así
  que el número es casi anecdótico.
- Copia de auditoría a Supabase y correo entrante (Gmail).
- Mapa de tablas.
- Errores 5xx de `server_errors`: los últimos y el conteo de 24 h. Se guardan 30 días.

**La restricción:** la cuenta gratis de Vercel ya se pausó una vez por pasar 1.000.000 de
invocaciones (2026-11-20). El monitoreo **no puede sumar invocaciones**: nada de consultas
automáticas nuevas ni de crons frecuentes. Todo lo que se mida se anota dentro de las peticiones
que ya existen. La propia pantalla de estado deja de medirse sola cada 30 s si nadie la está
mirando.

---

## 1. Estadísticas de uso

**Cómo se mide.** Una tabla de agregados por hora, nunca una fila por petición:

```
request_stats_hourly(
  hour timestamptz, route text, method text, status_class text,  -- '2xx' | '4xx' | '5xx'
  count int, total_ms bigint, max_ms int,
  buckets int[],          -- histograma: <50, <100, <250, <500, <1000, <2500, ≥2500 ms
  primary key (hour, route, method, status_class)
)
```

- `route` es la **plantilla** de Hono (`/api/v1/orders/:id`), no la ruta con ids: así las filas
  quedan acotadas (unas 200 rutas por hora como máximo).
- Cada instancia junta en memoria y vuelca con un `insert … on conflict do update` sumando:
  - cuando pasan 60 s o se juntan 200 peticiones;
  - al final de una petición, con `waitUntil`, sin demorar la respuesta.

  Si una instancia muere sin volcar, se pierden como mucho 60 s de conteo. Es aceptable.

- El p95 sale del histograma, sumando las instancias. Reemplaza al de "la instancia que contestó".
- Se guarda 90 días. La purga va en el cron diario que ya existe (`chat-retention`), sin cron
  nuevo.

**Qué muestra:**

- **Peticiones por hora**, últimas 24 h y 7 días, partidas por grupo:
  - panel;
  - público (pedido, seguimiento, encuestas);
  - reparto (`/reparto/:token`);
  - chat y presencia;
  - crons.

  Es la respuesta directa a "qué causó el pico del 26-oct" y avisa antes de acercarse al
  1.000.000 de Vercel.

- **Proyección del mes:** las invocaciones de los días transcurridos, llevadas a fin de mes y
  comparadas con el límite del plan.
  - Verde por debajo del 60 %, ámbar hasta el 85 %, rojo arriba.
  - Es una estimación: cuenta las peticiones a la API, que son casi todas las invocaciones.
- **Rutas más pedidas** y **rutas más lentas** (p95), con la cantidad de cada una.
- **Usuarios activos por día:** sesiones distintas que hicieron al menos una petición. Se guarda
  un conteo por día, sin nombres.
- **Tráfico público:** pedidos públicos iniciados y terminados, y seguimientos abiertos.

---

## 2. Tasas de error

- **Tasa de 5xx por hora:** 5xx sobre el total, en gráfico de 7 días, con una línea en el 1 %.
- **4xx aparte**, porque no son fallas del servidor pero dicen cosas:
  - 401/403 en ráfaga: alguien probando accesos, o una sesión vencida que reintenta en bucle;
  - 404 de un cron: así estuvo `chat-retention` sin correr un tiempo;
  - 429: límites alcanzados.
- **Errores agrupados.** Hoy `server_errors` es una lista suelta. Se agrupa por "huella": nombre del
  error y plantilla de la ruta. Cada grupo muestra:
  - cuántas veces pasó;
  - la primera y la última vez;
  - la versión en que apareció;
  - un botón **"Marcar resuelto"**. Si vuelve a pasar, se reabre.
- **Errores de la web.** Hoy un error en el navegador no queda en ningún lado.
  - `window.onerror` y `unhandledrejection` mandan a `POST /api/v1/client-errors`, con límite: el
    mismo error una vez por sesión, máximo 10 por sesión.
  - Datos que se envían: mensaje, pantalla, versión de la web y navegador. Nunca datos del
    formulario.
  - Van al mismo listado, marcados "web".
- **Buscar por número de solicitud.** El mensaje "Algo falló de nuestro lado" ya da el número; un
  buscador lo encuentra en `server_errors`, sin entrar a los logs de Vercel.

---

## 3. Control y diagnóstico

Tarjetas de verde, ámbar o rojo, arriba de todo. Cada una dice qué mirar o qué hacer.

1. **Migraciones.** Compara las aplicadas en la base (`drizzle.__drizzle_migrations`) con las que
   trae el código (el `_journal.json` empaquetado). Si falta una: "Falta correr la migración 0089:
   `pnpm db:migrate --produccion`". Es el error que más nos puede pasar, porque las migraciones de
   producción se corren a mano.
2. **Semillas.** Compara la última novedad y el último artículo de ayuda del código con los de la
   base: "Faltan 2 novedades: `pnpm db:seed-release-notes --produccion`".
3. **Versiones.** La de la API y la de la web tienen que coincidir.
   - La web se construye con el SHA en `import.meta.env` y lo manda en un header.
   - Si no coinciden, alguien tiene una pestaña vieja abierta o un deploy quedó a medias.
   - Se muestra cuántas peticiones de la última hora vinieron de una web vieja.
4. **Crons.** Cada corrida (`chat-retention`, `keep-alive`) anota hora, resultado y duración en
   `cron_runs`. La tarjeta se pone roja si pasaron más de 26 h sin una corrida buena.
5. **Supabase pausado.** Ya hay una prueba; la tarjeta lo dice en palabras ("Supabase está
   pausado: los deploys pueden fallar. Reactivalo desde su panel"). Es la causa de varios deploys
   fallidos.
6. **Base de datos (Neon):**
   - tamaño y crecimiento de la última semana;
   - conexiones abiertas;
   - las 10 consultas más lentas si `pg_stat_statements` está disponible (se consulta al abrir la
     sección, no en cada medición).
7. **Integraciones:** Google OAuth, correo (Resend), Gmail entrante, geocodificación y proveedores
   de IA. De cada una se muestra si está configurada, el último uso bueno y el último error.
8. **Pruebas a mano,** con permiso nuevo `system.manage` y auditadas. Ninguna toca datos de
   clientes:
   - mandar un correo de prueba a mi email;
   - geocodificar una dirección de ejemplo;
   - volver a medir las bases;
   - disparar el cron de retención.

**Alertas.** Un mail a los administradores cuando:

- una tarjeta pasa a rojo;
- la tasa de 5xx de la última hora supera el 5 %;
- la proyección del mes pasa el 85 %.

No se agrega un cron: se evalúa al volcar estadísticas o en el cron diario. Se manda una vez por
problema hasta que se resuelve, con el texto que dice qué hacer.

**La pantalla.** Pestañas Resumen · Uso · Errores · Diagnóstico · Tablas.

- Resumen: las tarjetas y los gráficos chicos.
- La medición automática corre sólo con la pestaña a la vista y se apaga a los 10 minutos sin
  actividad.

---

## 4. Fases

1. **Diagnóstico sin tablas nuevas:** migraciones, semillas, versiones, Supabase pausado,
   integraciones y medición sólo a la vista. Es lo más útil y lo más barato.
2. **Uso:** `request_stats_hourly` (migración en su propio commit), gráficos, proyección del mes
   y usuarios activos.
3. **Errores:** agrupados por huella, "resuelto", errores de la web y buscador por solicitud.
4. **Crons y alertas:** `cron_runs`, pruebas a mano con `system.manage` y mails de alerta.

## 5. Decisiones abiertas

- ¿A quién le llegan las alertas: a todos los superadmin o a una lista en Ajustes?
- ¿Límite del plan de Vercel fijo (1.000.000) o editable, por si se cambia de plan?
- ¿Los errores de la web se registran también en el sitio público, o sólo en el panel?
