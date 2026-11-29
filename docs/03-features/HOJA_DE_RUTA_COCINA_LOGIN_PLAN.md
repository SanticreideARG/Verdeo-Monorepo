# Hoja de ruta desde Pedidos, minisites de reparto y cocina, UI y login nuevo: plan (2026-11-28)

Estado: **plan**. Hecho: la imagen nueva del login (§5.4) y el enlace a la hoja de ruta (§1). Lo
demás espera aprobación.

Pedido del 2026-11-28:

1. En Pedidos, en la cabecera de cada día de reparto, un enlace a la hoja de ruta: "Gestionar hoja
   de ruta" si el reparto es hoy, "Ver hoja de ruta" si ya pasó (directo a esa hoja).
2. Mejorar la UI del minisite del repartidor.
3. Planificar un minisite para la cocina con la información completa de cada pedido del período en
   curso. No se implementa todavía.
4. Analizar la UI actual y corregir lo que corresponda.
5. Planificar un login nuevo: Google como ingreso principal, contraseña como segunda opción y la
   recuperación al final. Reemplazar la imagen del login por la nueva, girada 90°.

---

## 1. Enlace a la hoja de ruta en la cabecera del día

**Hecho (2026-11-28).** `lib/routeSheetLink.ts` decide texto y destino. Los días futuros quedan sin
enlace.

Dónde: Pedidos (`OrderIntakePage`), vista agrupada por fecha de entrega. La cabecera hoy dice
"Lunes 26 de octubre de 2026 · 20 pedidos". El enlace va a la derecha de esa línea, como texto
subrayado (no un botón: la cabecera no tiene que competir con la tabla).

| Día del grupo | Hojas de ruta ese día | Texto                      | Lleva a                                                                        |
| ------------- | --------------------- | -------------------------- | ------------------------------------------------------------------------------ |
| Hoy           | una o más             | Gestionar hoja de ruta     | Rutas → Hojas de ruta, con la de hoy abierta (`?vista=hojas&ruta=<id>`)        |
| Hoy           | ninguna               | Gestionar hoja de ruta     | Rutas → Repartos, con el reparto de hoy abierto (`?reparto=<id>`) para armarla |
| Pasado        | una                   | Ver hoja de ruta           | Esa hoja, directo (`?vista=hojas&ruta=<id>`)                                   |
| Pasado        | varias (por zona)     | Ver hojas de ruta (3)      | Rutas → Hojas de ruta filtrada por esa fecha (`?vista=hojas&fecha=<día>`)      |
| Pasado        | ninguna               | (sin enlace)               |                                                                                |
| Futuro        | cualquiera            | (sin enlace, ver decisión) |                                                                                |

- "Hoy" es `todayInOperation()`, la misma fecha que usa Rutas para separar vigentes de viejas.
- Permisos: sin `routes.read` no hay enlace. Con `routes.read` pero sin `routes.manage`, el de hoy
  también dice "Ver hoja de ruta".
- Hoy con varias hojas: se abre la primera por etiqueta y las otras quedan a un toque en la lista.

**Datos.** El listado de pedidos no sabe qué hojas hay. Un pedido liviano por carga de la lista:
`GET /api/v1/delivery/routes?from=<día>&to=<día>` (agregar el rango a `listRoutes`, que hoy trae
el histórico entero de la ciudad) y en la web un `Map<fecha, RouteSummary[]>`. No se suma nada a
cada pedido.

**Rutas.** `RoutesPage` ya lee `?reparto=` y `?vista=hojas`. Hay que sumar:

- `?ruta=<id>`: selecciona esa hoja y la abre.
- `?fecha=<día>`: filtra la lista por ese día.
- Si la hoja pedida es vieja, prende "Mostrar anteriores" sola.

**Pruebas.** Una prueba de la función que decide texto y destino (hoy, pasado con una y con
varias hojas, sin hojas, futuro, sin permiso) y una del rango de fechas en `listRoutes`.

**Decisión abierta.** Días futuros: ¿sin enlace, o "Armar hoja de ruta" cuando falta poco (por
ejemplo, mañana)? Propuesta: sin enlace por ahora.

---

## 2. Minisite del repartidor (`/reparto/:token`)

No entró en la auditoría de UI del 2026-10-31. Diagnóstico leyendo `DeliverySheetPage.tsx` y su CSS:

1. **"Avisar que voy" aparece recién al tocar "Confirmar"**, o sea al llegar. Es el aviso que se
   manda al salir hacia la parada, así que hoy llega tarde o no se manda.
2. **No hay "próxima parada".** Todas las paradas pesan igual y las hechas siguen arriba: a mitad
   de la ruta hay que bajar para encontrar la que sigue.
3. **"No se pudo entregar" se registra al elegir el motivo**, sin confirmar. Un toque equivocado en
   el desplegable marca la parada y no hay forma de volver atrás.
4. **No se puede deshacer** una entrega confirmada por error.
5. **El encabezado no queda fijo**: al bajar se pierden el avance y lo cobrado, que según el propio
   código es "la pregunta de todo el día".
6. La fecha sale en minúscula ("jueves 26 de noviembre").
7. Los avisos mandados se olvidan al recargar: el botón vuelve a habilitarse y se puede mandar
   "voy en camino" dos veces.
8. Si la oficina cambia la hoja (suma o saca un pedido), el teléfono no se entera hasta recargar.

**Propuesta, fase A (sólo web, sin cambios de API):**

- Encabezado fijo y compacto: ciudad y fecha ("Jueves 26 de noviembre"), "3 de 12" con barra de
  avance, Cobrado y A rendir.
- Arriba, la **próxima parada** destacada, con botones grandes (48 px o más) en el orden del
  trabajo: **Cómo llegar**, **Avisar que voy**, **Avisar que llegué**, **Entregar**.
- Las paradas siguientes, en tarjetas más chicas. Las hechas, plegadas al final ("8 entregadas ▾").
- "No se pudo entregar": elegir el motivo y después confirmar ("Marcar como no entregada").
- Recargar la hoja al volver a la pestaña (`visibilitychange`) para tomar cambios de la oficina.
- Contraste alto y letra más grande: se usa al sol y con una mano.

**Fase B (necesita API):**

- Deshacer: "Reabrir parada" durante el día, con auditoría.
- Avisos persistidos: la hoja trae qué avisos ya salieron por parada.
- Decisión abierta: ¿botón "Llamar" al cliente? Hoy la hoja manda sólo el nombre de pila, a
  propósito. Si se suma, sólo para la parada en curso.

---

## 3. Minisite de cocina (sólo plan, no se implementa todavía)

Objetivo: quien cocina o arma ve todo lo que necesita de cada pedido del período en curso, sin
entrar al panel.

**Acceso.** Un enlace con token como el del repartidor (`/cocina/:token`), por ciudad y período:

- Se genera desde Cocina con `production.generate`.
- Vence al cerrar el período y se puede dar de baja.
- Alternativa: un usuario con rol "cocina" que entra al panel. Propuesta: token, porque la cocina
  usa una tablet compartida y no conviene una sesión del panel abierta ahí.

**Qué muestra de cada pedido:**

- Número y nombre del cliente (decidir: completo, o nombre e inicial del apellido).
- Variedad, tamaño y unidades. En un Menú especial, los platos elegidos.
- **Tags** con modo de cocina ("Sin semillas"), destacados con su color.
- Instrucciones de dieta y notas para la cocina.
- Qué sale del stock (no se cocina) y qué se cocina.
- Día de entrega y reparto.

**Qué no muestra:** teléfono, dirección, pagos.

**Vistas:**

- Resumen arriba: viandas por variedad y tamaño, como la planilla de producción.
- Lista de pedidos con buscador por número o nombre, filtros por variedad, tag y día de entrega.
- A futuro: escanear un QR en la etiqueta para abrir ese pedido. Las etiquetas de producción de
  hoy no llevan QR: habría que sumarlo.
- Fase 2: marcar "armado" por pedido, con avance del período.

**Datos.** Reutiliza `liveKitchenSummary` (resumen y tags) y `loadOrders` (detalle). La API nueva
es `GET /api/v1/public/kitchen/:token`, de sólo lectura en la fase 1.

**Decisiones abiertas:**

- ¿Token o usuario?
- ¿Nombre completo o abreviado?
- ¿Incluye "armado" desde el principio?
- ¿Se ve el período siguiente cuando se abre antes de cerrar el actual?

---

## 4. Análisis de la UI actual

Base: la auditoría del 2026-10-31 (`AUDITORIA_UI_2026-10-31.md`), aplicada el 2026-11-06. Quedan
dos detalles chicos (puntos del carrusel de Estadísticas y casillas de 13 px).

Hallazgos nuevos, de la lista de Pedidos (captura del 26 de octubre) y del código:

1. **Teléfonos de otras provincias mal agrupados.** "+54 9 2658 4112 74": el 2658 (San Luis) no
   está en la lista de códigos de área y el número cae en el agrupado de a cuatro. Corrección: si
   el código no se conoce y el número tiene 10 dígitos, tomar 4 de área ("(02658) 15 41 1274").
   "+54 9 9378 6513 943" tiene 11 dígitos: está mal cargado. Mostrarlo tal cual con un aviso
   "Revisar teléfono".
2. **"Intuitivo 250 × 1" en la lista de Pedidos.** Desde el 2026-11-02 la web dice "Menú especial";
   en esta columna quedó el nombre guardado.
3. **Columnas en pantalla ancha.** Queda un hueco grande entre Dirección y Medio de pago, y otro
   entre Estado y Total. Corrección: Dirección más ancha (que no se parta en dos renglones) y el
   resto con ancho fijo.
4. **El minisite del repartidor** no se auditó nunca: ver §2.

Propuesta: aplicar 1 a 3 como correcciones chicas en un solo commit cuando lo apruebes. Después,
volver a correr el chequeo automático de las 40 pantallas en 375, 768 y 1440 px.

---

## 5. Login nuevo (plan)

**Hoy** (`LoginPage.tsx`):

- "Continuar con Google" arriba, como botón secundario y sólo si Supabase OAuth está configurado.
- Debajo, el formulario de contraseña siempre abierto.
- Al final, "Olvidé mi contraseña" y "Acceder con token".
- En el celular no se ve la imagen.

**Nuevo, en tres niveles:**

1. **Principal: Google.** Botón primario grande, "Continuar con Google", con el logo de Google
   oficial y no la "G" de texto.
2. **Secundario: contraseña.** Un enlace "Ingresar con email y contraseña" que despliega el
   formulario en el lugar. Se recuerda el último método usado en ese navegador: si fue
   contraseña, el formulario aparece abierto. Se guarda sólo el método, nunca el email.
3. **Por último, recuperación.** "¿No podés entrar?" despliega:
   - Olvidé mi contraseña.
   - Acceder con un token.
   - Pedirle el alta a un administrador.

**Errores de Google.** Hoy, con un email que no está dado de alta, `OAuthCallbackPage` muestra en
su propia pantalla "Tu cuenta de Google es válida, pero todavía no tiene acceso asignado en
Verdeo". El login nuevo lo muestra en el mismo login, con qué hacer: "Pedile a un administrador
que te dé de alta con ese email", y el botón para probar con otra cuenta.

**Casos:**

- Sin Google configurado (entorno local, por ejemplo): la contraseña pasa a ser el principal.
- Celular: una banda arriba con la imagen recortada, en lugar de no mostrarla.
- El acceso de clientes (`/mi-cuenta`) no cambia.

**Decisión abierta:** más adelante, ¿se permite desactivar la contraseña de un usuario para que
entre sólo con Google?

### 5.4 Imagen nueva del login: hecho (2026-11-28)

- Las hojas de Verdeo (`/brand/verdeo-hojas-login.webp`, 1904 × 755) reemplazan los círculos del
  lado derecho.
- La imagen se guarda apaisada y se gira 90° con CSS (`.login-art`): el pseudo-elemento toma el alto
  de la columna como ancho y el ancho como alto (unidades `cq*`), y girado la cubre entera.
- Un velo abajo sostiene el texto blanco.
- Probado en 1440 × 900 y 1100 × 1300.

---

## 6. Orden propuesto

1. Enlace a la hoja de ruta (§1): chico y de uso diario.
2. Correcciones de UI (§4.1 a §4.3).
3. Minisite del repartidor, fase A (§2).
4. Login nuevo (§5).
5. Minisite del repartidor, fase B, y minisite de cocina (§3), con las decisiones abiertas
   resueltas.
