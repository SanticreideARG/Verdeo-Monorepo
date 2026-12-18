# Backlog priorizado

Marcado a partir de IMPLEMENTATION_ROADMAP.md's "Estado (as built)" — ver ese documento y la sección
"As built" de cada feature doc para el detalle de qué exactamente quedó construido en cada V1/esqueleto.

## Historial con Hera (2026-11-03)

- [x] Cada persona ve y retoma sus conversaciones en Hera IA, y puede borrarlas. Migración 0080.
- [ ] Decidir cuánto tiempo se guardan: hoy quedan hasta que alguien las borre, con los textos pegados incluidos.

## Pantalla del pedido y reparto (2026-11-03)

- [x] Análisis contable por día de reparto: efectivo a rendir, transferencia cobrada y pendiente; también en el Excel.
- [x] Pedido: historial, "Cambiar cliente" y "Mover a otra ciudad" en el pie; datos sin líneas cortadas (la página heredaba reglas del modal).
- [x] Pedido: medio de pago y estado debajo de los ítems. El efectivo se lee como cobrado al terminar el día de entrega y la transferencia con el tilde. Es una lectura: Estadísticas y Por cobrar siguen mirando sólo el tilde.
- [x] Hera escribe otras versiones del mensaje de confirmación, sin recibir el nombre ni la dirección del cliente.
- [x] Corrige el enlace para llamar y el de WhatsApp en el pedido, que dejaban el número mal armado.
- [x] Usuarios y enlaces de chat traen todas las cuentas, no las primeras cien.

## Intuitivo pasa a Menú especial en la web (2026-11-02)

- [x] Textos de pedido público, carga de pedidos, armado del menú, cocina, stock y etiquetas.
- [ ] Sin tocar: el nombre guardado sigue "Intuitivo" (decisión del 2026-11-02), igual que API, backend, Excel, hojas de ruta y nombres internos. Por eso las pantallas que muestran el nombre guardado todavía dicen "Intuitivo".

## Contenidos: selector arriba (2026-11-02)

- [x] El selector de página pasa arriba; el editor y la vista previa quedan lado a lado, con la vista previa abierta de entrada en pantallas anchas.

## Hera (2026-11-02)

- [x] El asistente se llama Hera y el "Workbench de IA" pasa a "Hera IA" (ruta y claves internas sin cambios).
- [x] Lanzador único para la landing y el panel: mejor hover, saludo esporádico y caras que cambian con el panel abierto.
- [x] La sombra de la sección activa va siempre en la tarjeta de afuera, no en sus formularios.

## Barra y secciones (2026-11-02)

- [x] Desde tablet para arriba: logo, íconos del menú y avatares más grandes; sale "SCA"; el botón "Aa" pasa a "Apariencia", con ícono.
- [x] Con el menú contraído, el contador flota sobre la esquina del ícono y no lo corre.
- [x] Sombra suave en la sección bajo el cursor o con el foco adentro; sólo la más interna.

## "Es nuevo" por período (2026-11-02)

- [x] "NUEVO" en un pedido vale sólo en el primer período del cliente (`isNewOrder`): en el siguiente deja de salir, y al volver a elegir aquel período sigue saliendo. Vale para la lista y el informe del período.
- [x] La columna "¿Es nuevo?" es un tilde sin confirmación (`POST /orders/:id/new`): marca `orders.is_new_override` en los pedidos del cliente en ese período, no en otros.
- [x] La ficha del cliente sigue con su interruptor: "no es nuevo" a mano gana en todos los períodos; "nuevo" a mano no lo hace nuevo en períodos siguientes.

## Hojas de ruta: orden manual en el mapa (2026-11-02) — [norma](../03-features/DELIVERY_AND_ROUTES.md)

- [x] "Establecer orden manualmente": en una ruta en borrador, se tocan los puntos del mapa en orden; se puede deshacer, empezar de nuevo o cancelar, y se guarda con todas elegidas.
- [x] En escritorio, el selector de ruta pasa arriba y el mapa gana el ancho.

## Búho: consulta directa y total a rendir (2026-11-02) — [plan](../03-features/BUHO_WORKBENCH_PLAN.md)

- [x] Cuadro de diálogo arriba del Workbench: se pregunta directo, sin elegir modo ni prompt maestro. Las tareas armadas quedan debajo.
- [x] Total a rendir del reparto de hoy, calculado por el servidor: pedidos en efectivo, sin cancelados. Con `payments.read` (operador y superadmin).
- [ ] Fase 4: que el búho pida datos con filtros propios (herramientas), para preguntas por otra fecha, otra ciudad o por repartidor. Antes, probar el proveedor configurado.

## "Menú", no "vianda" (2026-11-02) — [glosario](../02-domain/DOMAIN_MODEL.md)

- [x] 1 menú = 5 viandas. Pantallas, mensajes del servidor, planilla del período, asistentes y ayuda cuentan menús. "Vianda" queda para el plato suelto.
- [ ] Términos y Privacidad siguen diciendo "vianda": son textos legales, para que los revise el responsable.

## Medio de pago "Sin pago" (2026-11-02) — [plan](../03-features/STOCK_COMO_PEDIDO_PLAN.md)

- [x] Fase 3.0. Elegido en el panel, el pedido da $0 y pide motivo, que queda en las notas. Se guarda por código (`sin_pago`), así el nombre se puede cambiar. Entrar o salir recalcula los precios de los mismos renglones, y al entrar se borra el cobro.
- [x] Fuera de Por cobrar, deudores, avisos, rendición por medio de pago, tilde de Cobrado y ticket promedio. Se sigue cocinando, etiquetando y entregando. Quien reparte ve "No cobrar".
- [x] No se ofrece en la página pública, el asistente ni la importación, y un pedido web con ese código se rechaza. En Ajustes sólo se le cambia el nombre: no se quita ni se desactiva.
- [ ] En estadísticas, una línea aparte: "N menús sin pago".
- [ ] El "18 de 24" del pie de Cobrado, con la lista paginada, todavía cuenta los sin pago en el 24.

## Mensaje del repartidor y barrio (2026-11-02)

- [x] "Copiar para el repartidor": toda parada dice qué hacer con el pago. Lo que no cobra quien reparte (transferencia) dice "No cobrar", sin monto ni medio; antes no decía nada y parecía un dato faltante. La planilla de la ruta, igual.
- [x] El mensaje y la planilla de la ruta no dicen "nuevo": ni una marca escrita en el nombre ni el "Nuevo" de "Menú Nuevo Keto".
- [x] Barrio: en el mensaje, en cada parada al lado de la dirección (reemplaza al encabezado por tandas); columna "Barrio" en la hoja Reparto del informe del período.

## Pedidos por correo: ciudad, aprobar, borrar y consultas con Hera (2026-11-06)

- [x] La lista de "Pedidos por correo para revisar" respeta la ciudad elegida arriba: la ciudad sale del asunto (`subjectLocality` + `matchLocalityToSite`, con alias "NQN" → Neuquén, "Capital Federal"/"CABA" → Buenos Aires, "MZA", "CBA"), se muestra en cada correo, y los de ciudades sin acceso no salen. Sin ciudad reconocible, aparece en todas. No guarda nada nuevo: se calcula al listar.
- [x] Pedido: Revisar · Aprobar · Borrar. "Aprobar" abre la revisión con `autoApprove` y aprueba sola si no hay nada pendiente (destildados por igual en el período o línea sin leer, ciudad, variedad, medio de pago recordado en el navegador). Correo repetido (mismo cliente y contenido en la semana): sin Aprobar. Consulta: Revisar · Borrar. Borrar = descartar, con confirmación.
- [x] Consultas: "Responder con Hera" (modo `buho_responder_cliente`, sólo el mensaje, sin nombre ni contacto), editable, Copiar, WhatsApp con el texto, email con el asunto.

## Importar por operación y hojas con varias zonas (2026-11-05)

- [x] Importar contactos con una operación entera (`operatingSiteId` en la planilla): cada domicilio va a la zona que nombra su columna Zona o, si no, Localidad/Ciudad (`zoneForCity`: exacta, parcial o ignorando letras dobles; "Este" y "Oeste" no se confunden), o a la primera zona activa de la operación, con aviso si la columna Zona nombra una que no existe. Plan de zonas: [ZONAS_PLAN.md](../07-operations/ZONAS_PLAN.md). La vista previa dice la zona de cada fila. Los clientes quedan en esa operación.
- [x] Teléfonos de la planilla sin pérdida (`importPhone`): diez dígitos significativos → `+549…`; con dígitos de más o de menos se guarda como vino y la fila trae un aviso (`warnings` en la vista previa, sin columna nueva); con menos de seis va a las notas. Antes uno de once dígitos se recortaba a los últimos diez sin aviso.
- [x] Una hoja de ruta con varias zonas: "Proponer ruta" tilda zonas (`geographicZoneIds`), y los días ruteables se calculan para esas zonas. Neuquén y Plottier, o zonas de Mendoza, salen en la misma hoja. "Armar las rutas por zona" de un reparto sigue haciendo una por zona.

## Clientes archivados fuera de las listas (2026-11-05)

- [x] Política: un cliente archivado no sale en la lista de Clientes, la exportación ni los buscadores (pedidos, cambiar cliente, chat, encuestas). `listCustomers` sin estado excluye `archived`; pedirlos con `status=archived` exige `customers.view_archived`, permiso sin rol por defecto. La ficha se sigue abriendo por enlace (un pedido viejo la nombra).
- [x] Panel de control → Clientes archivados (`/app/ajustes/clientes-archivados`): buscar, abrir la ficha y reactivar cambiando el estado.
- [x] Un teléfono o correo que ya es de un archivado dice qué pasa en vez del "ya existe" genérico (`customer_identities_active_value_unique`).

## Hojas de ruta editables y domicilios eliminables (2026-11-05)

- [x] Una hoja nunca es definitiva: borrador o publicada, se le suman pedidos del día sin hoja (`GET /delivery/routes/:id/available-orders`, `POST /delivery/routes/:id/stops`, al final de la hoja) y se le sacan paradas no entregadas (`DELETE /delivery/routes/:id/stops/:stopId`, el pedido queda libre y la numeración se rehace). "Establecer orden manualmente" también en publicadas. Una ruta completada no se toca. Auditoría `delivery.route_stops_added` y `delivery.route_stop_removed`.
- [x] Eliminar un domicilio desde la ficha del cliente: se da de baja (`active: false`, el PATCH que ya existía), no se borra, porque los pedidos lo siguen nombrando. La ficha muestra sólo los activos.

## Importar contactos: repetidos sin teléfono (2026-11-05)

- [x] Una fila sin teléfono ni correo se concilia por nombre y dirección, sin mayúsculas, tildes ni signos: "Repetido" si ya apareció en la planilla, "Ya existe" si coincide con un cliente cargado (`matchedBy` `address`, o `name` si la fila no trae dirección). Antes sólo se comparaban teléfonos y correos, y la misma persona cargada tres veces entraba tres veces.

## Pedidos: ordenar por entrega (2026-11-02)

- [x] Tilde "Ordenar por entrega" en la lista de Pedidos: un renglón destacado por fecha de entrega (día de la semana, fecha y cantidad) con sus pedidos abajo, en tabla y en tarjetas. Ordenar por una columna ordena adentro de cada fecha. Se recuerda por equipo.
- [x] Al final de cada fecha de "Ordenar por entrega", un renglón con "Total" y "Total efectivo" del día (sin cancelados; efectivo según el medio de pago marcado como efectivo, `isCashMethod`). `DataTable` acepta `groupBy.footer`, en tabla y tarjetas (pedido 2026-11-07).
- [x] Clientes 2, fase 2 (2026-11-10): ficha con pestañas, acciones rápidas, métricas, historial de cambios y pantalla completa en el teléfono (`CLIENTES_2_PLAN.md`, sección 7).
- [x] Estados simplificados (`docs/03-features/ESTADOS_SIMPLIFICADOS_PLAN.md`, 2026-11-09): sale Listo (migración 0081) y "Marcar listos" por zona; las hojas de ruta tienen un solo estado, se borran siempre y dan enlace desde que se crean.
- [ ] Quitar `publishRoute` y su endpoint, sin uso desde la pantalla.
- [x] Ubicar direcciones y cruce con la ficha (2026-11-09): `zoneNamedInAddress` (`@verdeo/geocoding`) deduce la zona de lo que sigue a la calle, al guardar el pedido y en `locateOrderAddress`. Con `needs_zone` el control ofrece las zonas y sigue en el lugar (`geographicZoneId` en `POST /orders/:id/locate`). Candidatos con mapa, enlace a Conciliar ubicaciones, oferta de ubicar en "Pedido registrado", y en la ficha "Direcciones usadas en pedidos, sin guardar" (`unsavedAddress`). Corregida de paso una expresión `/s+/` que cambiaba cada "s" por un espacio al editar la dirección de un pedido sin domicilio.
- [ ] Ubicar: que la IA proponga la zona cuando el texto no alcanza (hoy se elige a mano).
- [x] Período de trabajo compartido (pedido 2026-11-09): el elegido en Pedidos, Cocina y las dos de Etiquetas se recuerda por navegador (`lib/workingPeriod.ts`, sólo si no es el corriente) y `WorkingPeriodBanner` lo avisa en todas las pantallas con "Volver al corriente". `?cycleId=` sigue ganando y no se guarda.
- [x] Hojas de ruta, "Sumar pedidos" (2026-11-09): la lista se recarga al sacar una parada y se cierra al cambiar de hoja; ofrece también los pedidos del reparto de la hoja, aunque su fecha no coincida con la de la hoja.
- [x] Cocina, bloque "Especiales" (antes "Intuitivos", pedido 2026-11-09): sin número, título "tamaño cliente", un plato por renglón, renglón en blanco entre uno y otro. La cantidad se muestra sólo si es 2 o más. La hoja "Intuitivos" del Excel no cambia.
- [x] Mapa al cargar (pedido 2026-11-07): al guardar un domicilio nuevo (alta de cliente o "Agregar domicilio") se pide la búsqueda en el mapa sola (`requestLocation` en `CustomersPage`); la ficha muestra los candidatos para confirmar. Si falla, queda guardado y sigue "Actualizar ubicación". En Nuevo pedido, `AddressMap` chico con el domicilio del cliente elegido si tiene coordenadas, mientras la dirección escrita sea ésa.
- [ ] Nuevo pedido: "Ver en el mapa" para una dirección escrita a mano (sin domicilio guardado). Necesita buscarla en el momento.

## Importador de correos (2026-11-02) — [norma](../03-features/ORDERS_AND_SALES_CYCLES.md)

- [x] Ciudad por pedido en la vista previa: sugerida por el asunto del mail, o la elegida arriba; si no, se elige en el pedido o con "Ciudad para todos". Antes, con "Todas las ciudades", fallaba al importar ("Un cliente necesita una ciudad") sin forma de elegirla. La vista previa se calcula para cada ciudad (`bySite`), porque cada una puede tener su menú y sus ofertas; el servidor valida la ciudad contra la sesión.
- [x] Menús del formulario (`matchEmailOffering`, sólo mails): Vegetariano → Real, Paleo & Keto → Keto, Antiage & Detox → Anti-Age, con aviso por pedido. Si esa variedad no está publicada se elige a mano; no cae en otra.
- [x] "Importar" ya no queda muerto: el botón sólo se deshabilita mientras trabaja y dice lo que falta (ciudad, variedad, medio de pago). Un corte de red se avisa, en vez de quedar en "Importando…".
- [x] Varios mails pegados sin encabezado de reenvío se separan por "Celular:"; antes salían como un solo pedido a nombre del último.

## Temas: Verano y Calabaza (2026-11-01) — [plan](../03-features/TEMAS_TEMPORADA_PLAN.md)

- [x] Halloween termina el 31-oct a las 23:59; sus colores quedan como tema "Calabaza" (oscuro, sin telarañas ni calabaza).
- [x] Temporada Verano del 1-nov al 28-feb (cruza el año), también como tema "Verano": celeste arriba y blanco abajo, letras negras, acento e íconos verde intenso, brillo naranja en hover y foco. Sacarla se recuerda por temporada, no por año calendario.
- [ ] Tokens `--db-icon` y `--db-glow` para todos los temas (hoy el brillo naranja son reglas propias de Verano sobre los elementos principales).

## Orden de tamaños: 250 arriba, 400 abajo (2026-11-01) — [norma](../02-domain/PRODUCT_ORDER.md)

- [x] `compareSizes` ordena de menor a mayor: dentro de cada menú, 250 antes que 400, en todas las salidas (planilla "Pedido" y "Conciliado", informes, etiquetas, listas, formularios). El orden de los menús no cambia.

## Cocina: Cierre de pedidos sin atajos (2026-11-01)

- [x] Fuera "Imprimir", "Copiar para WhatsApp" y el enlace a Etiquetas de la barra de Cierre de pedidos (`KitchenPage`). Quedan "Descargar planilla", "Informe del período" y "Cerrar período". El servidor sigue sabiendo exportar en PDF y texto (`/production/:id/export`), sin botón que lo pida.
- [x] Sin selector de reparto: el consolidado y la planilla son siempre de todos los repartos del período (`?reparto=` sigue en el servidor y en Etiquetas). Período y acciones en un solo renglón.

## Pedidos: columna Zona (2026-11-01)

- [x] La columna "Zona" mostraba "—" en todos los pedidos: leía la zona del domicilio (`deliveryZone`, casi nunca cargada) y no la "Zona" que se escribe en el pedido (`deliveryDayText`, antes "Día de reparto"). Ahora muestra y ordena por la del pedido, con la del domicilio de respaldo (`zoneOf` en `orderColumns.tsx`).

## Cocina: cancelados y stock (2026-10-31)

Un cancelado en rojo en el aviso de cambios hacía pensar que se cocinaba, y un lote bajado a 0 por error desaparecía sin forma de deshacerlo.

- [x] El aviso "cambiaron N pedidos" (`KitchenSheetsPanel`) no muestra ni cuenta los cancelados. Lo cocinado se resuelve al cancelar o con "Enviar a stock".
- [x] La tarjeta de stock de Cocina (`ProductionStockPanel`) va plegada; cerrada muestra los totales. "Stock para el cierre" queda en desuso mientras el stock se carga desde Pedidos.
- [x] Los lotes en 0 sin venderse (por − o "Dar de baja") se ven plegados, con su +.

## Cambiar el cliente de un pedido (2026-10-31)

Pedidos cargados a nombre de "nn" (como stock) que había que pasar a los clientes reales. Antes sólo se podía cancelar y volver a cargar.

- [x] `PATCH /orders/:id` acepta `customerId`: el pedido pasa al cliente nuevo con platos, período, precio, pago y cobro; el domicilio sale del cliente nuevo (el elegido, el principal de la ciudad o uno escrito). Mismo permiso que editar (`orders.edit`). No cambia de ciudad, y un pedido cancelado no cambia de cliente. Revisión y auditoría con el cliente anterior y el nuevo. Sin migración.
- [x] "Cambiar cliente" en la ficha del pedido (`ChangeCustomerDialog`): buscar o crear el cliente, elegir domicilio u "Otra dirección…".
- [x] Ayuda (`pedidos-cambiar-cliente`) y novedad.
- [x] "Enviar a stock" en el mismo diálogo (pedidos confirmados, permiso `orders.cancel`): cancela con `toStock` y las viandas quedan como lote en Stock disponible. Una confirmación; dos si el pedido figura cobrado.

## Clientes 2 (plan, 2026-11-07) — [plan](../03-features/CLIENTES_2_PLAN.md)

Replanteo completo de Clientes sin perder nada: encabezado con total y "Más", filtros y orden, vistas Tarjetas y Columnas, ficha con acciones rápidas, métricas y pestañas; después, el análisis de clientes frecuentes.

- [ ] Fase 1: lista y columnas.
  - [x] Total del padrón en la primera página (`total` en `GET /customers`, sin búsqueda) y carga al bajar (por scroll de la lista o de la página).
  - [x] Teléfono y WhatsApp del mismo número en una tarjeta (`phoneKey`), con enlace a WhatsApp.
  - [x] Orden (nombre —por defecto—, último pedido, pedidos, gastado, alta), filtros (zona, barrio, nuevos, con deuda, sin pedir hace N semanas, sin ubicar) y columnas nuevas por fila: `GET /customers` con `sort` u `offset` usa `browseCustomers` (desplazamiento, total exacto de lo filtrado, búsqueda por contacto en la misma consulta). Sin `sort`/`offset`, la lista por cursor de siempre (exportación, archivados, buscadores).
  - [x] Barra de Clientes: buscar, "Ordenar" (se recuerda), "Filtros" con contador, "Tarjetas · Columnas" (se recuerda). Tarjetas con zona, último pedido, deuda y "sin ubicar".
  - [x] Vista Columnas con `DataTable` (`CustomerTable`): selector de columnas, totales al pie, doble clic abre la ficha como panel lateral (Escape cierra), carga al bajar.
  - [ ] Filtro por barrio en la pantalla (la API ya lo acepta; falta un listado de barrios para elegir).
- [ ] Fase 2: ficha con pestañas, acciones rápidas, métricas e historial; pantalla completa en el teléfono.
- [ ] Fase 3: encabezado con "Más", Importar como diálogo, "Exportar lo que veo".
- [ ] Fase 4: análisis de frecuentes (segmentos, cohortes, mejores clientes, alertas). "Frecuente" = pidió en 3 o más de las últimas 6 semanas (confirmado 2026-11-07). Sin etiquetas propias.

## Buscar sin importar las tildes (2026-11-07)

- [x] Base: `ilikeIgnoringAccents` (`packages/db/src/repositories/accent-search.ts`) con `translate`, sin la extensión `unaccent` (no hace falta migración). En la búsqueda de clientes y en la de pedidos por nombre.
- [x] Panel: `foldText` (`apps/web/src/lib/text.ts`) en el buscador del chat, en Usuarios y al avisar de un nombre de zona repetido.
- Ya ignoraban tildes: el importador de clientes (zonas, encabezados), la ciudad de los correos, las variedades de los pedidos importados, la Ayuda y el índice del Panel de control.

## Pedidos por correo en el teléfono (2026-11-06)

- [x] Botones en una fila de tres debajo de cada correo. `.inbound-panel li > div` les daba `display: grid` y los apilaba (a veces a la derecha). Tipo, ciudad y repetido en un renglón de chips.
- [x] La lista se pliega desde el título (`verdeo-correos-abierto` en el navegador); arranca abierta.
- [x] `heraSay(texto)`: Hera dice algo en su globo 9 s (evento `verdeo:hera-dice`, con `role="status"` para lectores de pantalla). Lo usa la revisión de una consulta en vez del párrafo fijo. Sobre un diálogo, el búho se esconde mientras no habla y, cuando habla, sube por encima del pie.
- [x] La ciudad de un correo se reconoce también por el slug y el prefijo de la operación: renombrar Neuquén a "Valle" no deja sin ciudad a "Pedido online NQN".

## Renombrar ciudades y zonas (2026-11-06)

- [x] Zonas geográficas: "Renombrar" en cada ciudad y "Nombre" en los datos de cada zona. La API ya lo aceptaba (`PATCH /operating-sites/:id` y `/zones/:id` con `displayName`); faltaba en la pantalla. El slug y el prefijo de pedidos no cambian. Avisa si otra zona de la ciudad ya tiene ese nombre.
- [ ] Unificar Neuquén y Río Negro: ver la propuesta en la conversación del 2026-11-06 (pasar zonas de una operación a otra sin tocar el historial). Pendiente de decisión.

## Cobros, stock y planillas (2026-12-18)

- [x] **Incidente: Morosos con lo de esta semana.** La cocina cierra antes de repartir y la deuda miraba sólo el cierre. Ahora hace falta el período cerrado y la entrega pasada (`closedAndDeliveredSql`); también para la deuda de Clientes y para dar de baja un período. Con "días después de la entrega" no cambia.
- [x] **Incidente: lo vendido desde Editar seguía en "Stock disponible".** La cuenta estaba bien; la pantalla no la volvía a pedir. Ahora se renueva con cualquier cambio de un pedido (`reloadAfterChange`).
- [x] **Informe del período:** "Producción" es la planilla de lunes a viernes. La de unidades, pedidos y excepciones sigue en Cocina ("Producción base").
- [x] **Stock de otras semanas en las planillas** (`previousStock`): debajo del total en "Pedido"/"Producción" y "Conciliado", lo vendido en el período y lo que queda. No suma al total.
- [ ] **Todo el stock en una sola ventana:** mostrar los pedidos a nombre de "Stock" en "Stock disponible" y venderlos desde ahí. Falta que el equipo responda el cuestionario; ver [Stock como pedido](../03-features/STOCK_COMO_PEDIDO_PLAN.md).

## Cuatro arreglos de la revisión de pantallas (2026-12-18)

- [x] **Nuevo pedido y Editar en notebook:** el menú lateral tapaba la parte izquierda del diálogo. Con un diálogo abierto, el área de trabajo sube por encima del menú.
- [x] **Pedido web:** ya no elige Buenos Aires sola. Sin ciudad (o con una del enlace que no existe) se pregunta antes de mostrar menú y precios; si el menú de la ciudad no carga, no queda a la vista el de la anterior.
- [x] **Portada:** la palabra que rota se lee sobre el fondo oscuro.
- [x] **Inicio del teléfono:** muestra el reparto de hoy y no dice "Todo al día" si faltan hojas de ruta, confirmar o ubicar.
- [ ] El borrador del pedido web (`useFormDraft`) parece no guardarse: el formulario se monta después de cargar el menú y el efecto ya corrió. Confirmar y, si es así, arreglarlo cuidando variedad y tamaño.
- [ ] Siguen, en orden: control antes de cerrar el período y semana precargada (fechas y precios); confirmar y cobrar varios juntos; el pedido web en el teléfono (formulario antes que el resumen, pasos con estilo); mensaje de cuenta bloqueada en el login; tira de la semana por ciudad.

## Sumar stock a un pedido ya cargado (2026-12-17)

- [x] **Editar pedido:** "Agregar variedad" ofrece también lo ya cocinado de la ciudad del pedido ("Del stock"), con su período y cuántos quedan. Antes había que cancelar y cargar todo de nuevo. El renglón del stock no deja cambiar variedad ni platos, y topa las unidades en lo que queda.
- [x] **Con el período cerrado** se puede sumar o sacar stock sin autorización (`sameCookedItems`): no cambia lo que se cocina. Cambiar lo demás sigue trabado.
- [ ] El stock de la semana en curso ("Sale del stock") es del pedido entero y no de un renglón: no se puede mezclar con lo encargado hasta que el período cierra y pasa a lotes.

## Cada cocina cierra por su cuenta (2026-12-17)

- [x] **Incidente:** "Cerrar período" en Cocina cerraba el período en todas las ciudades aunque hubiera una elegida: el cierre era un solo estado de la semana (`sales_cycles.status`). Trababa los pedidos de las que seguían trabajando, congelaba su planilla, pasaba su stock a lotes y volvía deuda lo que no habían cobrado.
- [x] **Por ciudad:** migración 0092 (`sales_cycle_site_dates.closed_at`). `POST /api/v1/production/:cycleId/closed` actúa sobre la ciudad elegida arriba; con "Todas las ciudades", sobre todas. La semana queda cerrada entera cuando cierra la última ciudad que la usa (con menú propio o con pedidos). Reabrir una ciudad de una semana cerrada entera deja cerradas las demás.
- [x] Miran el cierre de la ciudad del pedido: editar lo que se cocina, cambiar de estado, mover de período, precios por ubicación, planilla congelada, informe del período, stock que pasa a lotes y Morosos (`closedPeriodSql`).
- [x] Cocina dice en qué ciudad se cierra o se reabre y, con todas, cuáles ya cerraron. Publicar el menú de una ciudad ya no reabre las otras.
- [x] Al publicar una semana nueva con "Todas las ciudades", el aviso para cerrar la anterior ya no viene tildado y dice que cierra en todas.

## Por cobrar: Pendientes, Morosos y exportar (2026-12-16)

- [x] **Pestañas:** "En curso" pasa a ser "Pendientes", la primera y la que abre; "Por cobrar" (períodos cerrados) pasa a "Morosos". La pantalla se sigue llamando Por cobrar. La pestaña va en la dirección (`?vista=morosos`): la ficha del cliente enlaza directo ahí.
- [x] **Ciudad** al lado de Período: es la misma elección que la de la barra de arriba. La pestaña y el filtro de entrega no se pierden al cambiarla.
- [x] **Todos / Por entregar / Entregados** (`byDelivery`). Con ese filtro no se ofrece dar de baja un período entero, porque esa acción no mira la entrega.
- [x] "Lo que más se debe" pasa a "Por monto".
- [x] **Exportar lista:** `GET /api/v1/receivables/export` (`payments.read`), un renglón por pedido con los filtros y el orden de la pantalla, y las columnas a elección. El diálogo (`ColumnExportDialog`) es el mismo que el de Clientes.

## Intuitivos grandes y una etiqueta por bolsa (2026-12-16)

- [x] **Incidente:** un pedido con dos Intuitivos iguales imprimía una sola vertical. `menuGroups` usaba como clave pedido + variedad + tamaño + número de unidad, y la numeración arranca de cero en cada renglón: el segundo se tomaba por repetido. Pasaba también con dos renglones de una misma variedad fija. Ahora se numeran las etiquetas del pedido; la primera conserva su clave, así lo ya impreso se reconoce.
- [x] **Una vertical por bolsa:** `bagCount` (`packages/orders/src/bags.ts`): hasta 6 platos, una; 7 a 12, dos; 13 a 18, tres. La cuenta es por cada Intuitivo y no por el total del pedido: 3 + 3 son dos bolsas. Se corrige con − y + en Etiquetas.
- [x] **Sin mínimo de platos para el equipo** en Nuevo pedido, al editar y al cargar un Intuitivo de otro período; el precio sale de la regla de la ciudad. El formulario público y los importadores (correo y planilla) mantienen el del tamaño (`requireFullComposition`): ahí una lista corta es un plato que no se leyó.
- [x] **"Separar en N menús"** en Nuevo pedido y al editar: parte un Intuitivo de más de 6 platos en uno por bolsa (13 → 5, 5 y 3; 11 → 6 y 5).
- [x] **Hoja de reparto del informe del período** con la misma cuenta (era una cada 5 platos, y contaba una sola vez un renglón de varias unidades).
- [ ] La "Versión anterior" de Etiquetas sigue con una por vianda.

## Por cobrar: el período en curso (2026-12-16)

- [x] **Pestaña "En curso"** en Por cobrar: los pedidos confirmados, listos o entregados sin cobrar que todavía no son deuda. Antes sólo se veían los de períodos cerrados y la pantalla no decía que faltaban. `GET /api/v1/receivables?stage=upcoming` (`upcomingSql`, complemento exacto de `receivableSql`). No suma a la deuda: la columna Deuda de Clientes, la ficha, el asistente y los informes quedan igual. Se puede cobrar y avisar por WhatsApp; no dar de baja.
- [x] Las pestañas de Por cobrar usan los colores del tema: en los oscuros la activa no se leía.

## Entre un período y otro (2026-12-14)

- [x] **Incidente (Valle, 13 y 14/12):** Nuevo pedido sin variedades y los correos sin importar ("No está en el menú" hasta en "Menú Real 400", y "Esta ciudad no tiene un menú publicado"). No era la base: Valle cierra antes que el resto (fecha propia; DIC 3 cierra el 19/12 y no el 21/12) y DIC 3 abrió el 14/12 a las 12:23. En el medio `currentPublishedMenu` no tenía menú vigente para Valle. "Se solucionó solo" al abrir DIC 3.
- [x] **Al próximo período:** `menuForOrders` (correos e importación de planillas) usa el período abierto y, si la ciudad está entre uno y otro, el próximo ya publicado. Un pedido que llega con el período cerrado es del siguiente.
- [x] **El aviso dice por qué:** `periodNotice` en la vista previa: "Valle no tiene período abierto (DIC 2 cerró el …): el pedido va a DIC 3, que abre el …", o, sin próximo publicado, que hay que publicarlo o dejar el correo pendiente. Reemplaza el "no está en el menú" de cada variedad.
- [x] **Nuevo pedido:** un período sin variedades lo dice y ofrece "Volver a cargar el menú" (el 14/12 a las 12:41 la pantalla seguía cargada de antes de que DIC 3 tuviera su menú y el desplegable quedaba vacío). Un período ya cerrado avisa que el pedido entra igual en ese período.
- [ ] **Decidir** si Valle tiene que cerrar antes que las demás ciudades, o si fue una fecha cargada de más.
- [ ] **Acceso de sólo lectura a producción** para diagnosticar (propuesto el 14/12): usuario de Postgres con SELECT sólo sobre tablas de configuración y estado, cadena en una variable de entorno local, nunca en el chat ni en el repo.

## Pedidos por correo: el cliente y la ciudad correctos (2026-12-10)

- [x] **Incidente (Mendoza, 2026-12-10):** un pedido nuevo de Neuquén firmado "Evelyn" apareció en Mendoza, atado a la Evelyn de Mendoza y con su celular, con un precio que no era el de Mendoza. Dos causas:
  - La vista previa buscaba el cliente **en todas las ciudades**, y el nombre exacto solo alcanzaba para elegirlo ("Evelyn" a secas). Ahora se busca en la ciudad del pedido. Lo que coincide en otra ciudad (por nombre, celular o correo) queda como candidato con la ciudad al lado ("Evelyn (Mendoza)"), sin elegirse. El nombre solo elige al cliente si es nombre y apellido, único en la ciudad, y el pedido no trae un celular o correo que no sea el suyo.
  - La lista ubicaba cada correo por la ciudad del **asunto**, pero la vista previa sólo miraba el cuerpo: sin "Ciudad" en el cuerpo, el pedido iba a la ciudad elegida arriba. Ahora el asunto cuenta.
- [x] **Vuelve "Revisar"** en la lista de pedidos por correo: la fila entera abre, pero sin el botón no se descubría ("me desapareció la opción de revisar"). Tres columnas fijas: Revisar, Aprobar, Borrar.
- [ ] **El precio**: el pedido toma el precio del menú de la ciudad en la que se carga. Si Mendoza no tiene su menú abierto, `currentPublishedMenu` usa el general en silencio, con sus precios. Revisar con el pedido a la vista si fue eso, y si conviene avisarlo en la vista previa.

## Ciudades por persona, Contabilidad, Panel para operadores (2026-12-08)

- [x] **Incidente: las cuentas de operador sin selector de ciudad.** `/api/v1/scope` les devolvía `{"canSelectGlobal":false,"defaultSiteId":null,"sites":[]}`: ninguna ciudad asignada y sin `sites.access_all`. Rastreo: ningún cambio desplegado ese día toca ciudades de cuentas ni permisos de roles (0089 crea tablas de cobros, 0090 agrega `short_name`; los seeds son ayuda y novedades; tampoco hay pantalla ni endpoint que cambie los permisos de un rol). Lo que sí cambia el alcance de una cuenta es su rol o sus excepciones desde Usuarios (`user.roles_updated`, `user.permission_overrides_updated` en Auditoría): una cuenta que veía todas por su rol y pasa a operador sin ciudad asignada queda así. Mitigación en producción: todas las cuentas con superusuario, temporalmente.
- [x] **Fuga cerrada:** una cuenta sin ciudades y sin vista global tenía "default" null, que es justamente la vista de todas las ciudades: veía los datos de todas sin selector. Ahora `resolveScopeSelection` responde 403 con "Tu usuario no tiene ninguna ciudad asignada…". La barra muestra "Sin ciudad asignada" en vez de esconder el selector.
- [x] **Ciudades en Usuarios**: en la ficha de cada persona, las ciudades que ve (varias) y con cuál entra. `GET/PUT /api/v1/users/:id/sites` (`users.read` / `users.edit`), auditado como `user.sites_updated`. Antes sólo se elegía una al crear la cuenta y no había cómo cambiarla.
- [x] **Contabilidad** (antes "Estadísticas"): sólo superusuarios. Migración `0091_contabilidad_y_panel_operador` saca `stats.read` a todo rol que no sea superadmin y las excepciones que se lo den a alguien que no lo es. Quien no tiene Contabilidad ve "Encuestas" como entrada propia del menú. Con todas las cuentas en superusuario, la restricción no se nota hasta volver a los roles de cada uno.
- [x] **Panel de control para el operador** (`settings.access`, en `role-defaults.ts` y en la 0091): ve Ciudades y zonas, Reparto y Direcciones (para leer), Tags, Cobros y Apariencia. Menú pide ahora `production.generate` y Medios de pago `payments.override` para verse en el panel.
- [x] **Informe del período** con las planillas de cocina: hojas "Conciliado" y "Producción" a continuación de "Pedidos" y "Reparto", con lo que hay ahora (como "Consolidado al momento"), sin congelar ni anotar una planilla enviada. Sólo con `production.read` y sin recorte de zona o reparto.
- [x] **Pedidos por correo para revisar**: toda la fila abre el correo (antes, un botón "Revisar" más), con un tono al pasar el mouse. Aprobar y Borrar en dos columnas fijas: la fila sin "Aprobar" corría "Borrar" y no quedaban alineados.
- [ ] **Volver a los roles**: pasar a operador las cuentas que no son superusuario, asignarles ciudades en Usuarios y correr la 0091.
- [ ] **Auditoría de seguridad completa** (checklist, 2026-12-08 a la noche):
  - [ ] Permisos: cada endpoint de `app.ts` pide su permiso (buscar handlers sin `permissions.includes` ni `requirePermission`); los de `settings.access` revisados contra lo que el operador ve ahora.
  - [ ] Alcance por ciudad: todo endpoint que lee pedidos, clientes, cobros, stock o reparto pasa por `resolveScopeSelection`; ninguno acepta `operatingSiteId` del cuerpo sin cruzarlo con el alcance.
  - [ ] Cuentas: quién es superusuario, quién tiene excepciones, cuentas inactivas o sin uso, sesiones abiertas viejas.
  - [ ] Sesiones y cookies: `HttpOnly`, `Secure`, `SameSite`, vencimiento, cierre de sesión que invalida en el servidor.
  - [ ] Enlaces públicos: `/reparto/:token`, seguimiento de pedido, tokens de acceso; que venzan y no expongan más de lo necesario.
  - [ ] Entradas: validación zod en cada cuerpo y query; subida de archivos (fotos, planillas) con tipo y tamaño; nada de HTML sin escapar.
  - [ ] Webhooks y correo entrante: firma verificada (`readSignedInbound`), reintentos sin duplicar.
  - [ ] IA: límites diarios, que el prompt no reciba datos de otra ciudad, costos.
  - [ ] Secretos: nada en el repo ni en logs; variables de Vercel revisadas; rotación de las que se compartieron.
  - [ ] Dependencias: `pnpm audit`, versiones con avisos.
  - [ ] Cabeceras: CORS sólo al origen de la web, CSP, `cache-control: no-store` en lo privado.
  - [ ] Respaldos: que existan, que se puedan restaurar, quién los puede bajar.

## Nuevo pedido y Editar en modales, cliente desde un correo (2026-12-08)

- [x] **Nuevo pedido** se abre en un modal encima de la lista (antes, un formulario abajo de los avisos y paneles: había que bajar a buscarlo). En el teléfono, a pantalla completa. Cerrar no borra nada: el borrador queda. Escape cierra, salvo con la lista de clientes abierta; un clic afuera no.
- [x] **Editar** desde el menú ⋯ de Pedidos abre el formulario de edición en un modal, ya abierto, sin ir a la ficha. El formulario pasó a `components/OrderEditForm.tsx` y lo usan la ficha y el modal (`OrderEditDialog`).
- [x] Al editar, el **mapa** del domicilio está a la vista desde el principio: a la derecha y fijo al bajar en pantalla ancha, arriba de los campos en el teléfono.
- [x] Al elegir un cliente, **medio de pago y origen** se completan con los de su último pedido, con la regla de la zona: sólo un campo vacío o uno completado solo para otro cliente. No se copia un "sin cargo" ni un pago dividido.
- [x] **Limpieza del formulario**: "Nuevo cliente" y "Cambiar" dejaban la dirección y la zona del cliente anterior, y "Cargar otro pedido" vaciaba los campos pero no el domicilio (que es estado de React, no del formulario). Ahora hay dos funciones, `clearCustomerFields` y `clearIntakeForm`, que usan los cuatro botones.
- [x] El **período** de Nuevo pedido, en un desplegable con los 8 más recientes (el último arriba; el elegido siempre está). Los botones de largo desparejo ocupaban dos renglones.
- [x] **Correo sin pedido → cliente**: la consulta guarda la dirección y la ciudad del formulario (el "Ciudad :" del cuerpo, si el asunto no la trae). "Crear cliente" abre el alta de Clientes con nombre, teléfono, email, dirección y una nota del correo; la zona la elige quien revisa. Los datos viajan en el estado de la navegación, no en la URL. Las consultas que llegaron antes se vuelven a leer del cuerpo al abrirlas.
- [x] Pedidos: un poco de aire entre la barra de filtros y los avisos.

## Nombre corto de las zonas y Reportes inteligentes (2026-12-05)

- [x] Zonas con **nombre corto** para el equipo (migración `0090_zonas_nombre_corto`: `geographic_zones.short_name`, opcional). Pedido de Valle: que la Zona diga "SUR", "CENTRO", "NORTE" en vez de "Neuquén Sur". Se carga en Panel de control → Zonas, tocando la zona ("Nombre corto (opcional)"); vacío, se ve el completo. No se repite dentro de una ciudad.
- [x] Lo usan, con `zoneLabelSql()` (el corto si hay, si no el completo): la columna y el filtro Zona de Pedidos, la Zona que se copia al pedido desde el domicilio (alta y cambio de domicilio), las hojas de ruta ("Martes · SUR"), Por cobrar y los domicilios de Clientes.
- [x] Siguen con el nombre completo: lo que ven los clientes (formulario público), la búsqueda en el mapa y el reconocimiento de la zona escrita en una dirección. "Neuquén Sur" ayuda a ubicar; "SUR" no.
- [x] Pedidos ya cargados con el nombre completo copiado en la Zona: se leen con el corto, sin reescribir el pedido. Al cambiar de domicilio, la Zona sigue al domicilio nuevo si la escrita era la del anterior, con el nombre completo o el corto.
- [x] **Reportes inteligentes**, una pestaña nueva de Estadísticas (`/app/estadisticas/reportes`). Se elige qué mirar (panorama, ventas, cobros, ciudades, menú), el rango, la ciudad y, si se quiere, una pregunta. `POST /api/v1/stats/report` (`stats.read`) calcula los números con las mismas consultas de Estadísticas (indicadores, demanda, análisis contable y, con rango cerrado, el período anterior del mismo largo con los cambios ya calculados) y la tarea `stats_report` los redacta con el proveedor configurado (DeepSeek hoy). La IA no hace cuentas. Treinta por persona y por día; queda en el registro de ejecuciones con su costo, y su instrucción se puede reemplazar desde el Workbench.
- [x] El reporte se pinta sin HTML (títulos, viñetas, negrita) y se puede copiar. Se guarda el último mientras dura la pestaña del navegador.

## Mi perfil rehecho (2026-12-05)

- [x] Los dos formularios sueltos pasan a ser un panel. Arriba, la cuenta: foto grande ("Cambiar foto"), nombre, correo, "En Verdeo desde marzo de 2026 · hace 9 meses" y los roles. Debajo, fichas con días en Verdeo, acciones de los últimos 30 días (y el total), pedidos cargados, mensajes en el chat y última actividad.
- [x] `GET /api/v1/me/summary` (sólo sesión, como el resto de `/me`), con `PostgresAccountSummaryService`: todo sale de tablas que ya existen (usuarios, roles, `auth_identities`, auditoría por `actor_user_id`, `staff_messages`). Sin contadores aparte que se desincronicen. "Pedidos cargados" son las acciones `order.created` a su nombre.
- [x] "Seguridad y recuperación", numerada en el orden en que se necesita: 1) correo de recuperación con "Mandarme el enlace" (el mismo de "¿Olvidaste tu contraseña?"), 2) contraseña (el formulario se abre con "Cambiar contraseña"), 3) formas de entrar (email y contraseña, Google), 4) sesiones abiertas, con "Cerrar" en cada una y "Cerrar las otras".
- [x] Tema Lima: lo relleno de lima (botón principal, inicial de la barra y del menú) lleva letra negra; la blanca daba 1.3:1.

## Fotos de perfil verticales, sin "Ocultar apellidos" y Contable agrupado por ciudad (2026-12-05)

- [x] Una foto de perfil vertical rompía todos los lugares donde sale (perfil, barra de arriba, chat): el contenedor es una grilla de fila automática y el `height: 100%` de la imagen no tenía contra qué resolverse, así que la foto tomaba su alto natural. Ahora la imagen se apoya en el contenedor (`position: absolute; inset: 0`) y se recorta al centro con `object-fit: cover`, sea cual sea la proporción.
- [x] Se sacó "Ocultar apellidos" de las columnas de Pedidos (pantalla y Excel del período). No queda nadie trabado con los apellidos tapados: la preferencia guardada ya no se lee. El artículo de ayuda `pedidos-apellidos` se desactiva con `db:seed-help` (nueva lista `RETIRED_HELP_ARTICLE_KEYS`). Las rutas y el mensaje de reparto siguen sin apellidos, como siempre.
- [x] Estadísticas → Análisis contable: con más de una ciudad en la tabla ("Todas"), la casilla "Agrupar por ciudad" junta los períodos (o los días de reparto) de cada ciudad bajo una fila con su subtotal. El Excel no cambia.

## Temas Hoja y Lima, Verano para todo el año, sprint en Estado del sistema y Por cobrar con ciudad (2026-12-05)

- [x] Verano deja de ser temporada ("Verano vino para quedarse"): sale de `SEASONS` y queda como tema elegible todo el año. Ya no aparece la casilla "Tema de Verano (hasta el 28 de febrero)"; quien lo tenía puesto por la temporada vuelve a su tema y puede elegir Verano en Apariencia. Halloween sigue igual.
- [x] Dos temas nuevos, con los colores del logo. **Hoja** (claro): fondo crema como las letras de VERDEO, verde hoja de acento (#1f7a2c, 5.6:1 sobre blanco), mostaza y celeste pálido en la viñeta. **Lima** (oscuro): negro, superficies azul noche y acento amarillo lima (#c8f031, más de 14:1 sobre el negro; la letra sobre el lima es el negro del fondo).
- [x] Un solo catálogo de temas (`apps/web/src/lib/themes.ts`) para el menú de Apariencia y el Panel de control: el de la página de Apariencia estaba repetido y le faltaban Verano y Calabaza.
- [x] La tarjeta "Sprint actual" sale del tablero (la veía todo el equipo) y pasa al final de Estado del sistema. El inicio queda en una columna.
- [x] Por cobrar: la ciudad de cada cliente al lado del nombre y los períodos de la deuda en la fila. Cada pedido trae además número, estado, viandas, total, zona, dirección, franja, nota, cuándo y por dónde se cargó (`listReceivables` suma `siteName`, `zoneName`, `addressLine1/2`, `deliveryTimeSlot`, `notes`, `source`, `createdAt`, `units`).

## Consejos al pasar el mouse, y la barra de guardar en el teléfono (2026-12-05)

- [x] Consejos al pasar el mouse (sólo escritorio): un elemento con `data-tip` muestra, a los 350 ms, un globo chico al lado del búho; se va a los 120 ms de salir. `HoverTip` en `DashboardShell`. Se apagan desde la ayuda del búho ("Consejos al pasar el mouse", `verdeo-consejos` en el navegador).
- [x] Con los consejos prendidos, las aclaraciones fijas que repiten un consejo (`data-tip-inline`) dejan de ocupar lugar en escritorio; los lectores de pantalla las siguen leyendo. Primeras: "Sale del stock" y "Ya cocinado" en Nuevo pedido. También el menú lateral, una línea por sección.
- [x] Nuevo pedido en el teléfono: la barra fija de guardar apretaba los tres botones en una fila ("Guardar como borrador" de tres renglones, "Limpiar" afuera de la pantalla) y el búho tapaba la esquina derecha. Ahora el total va en su renglón, los botones bajan de renglón y queda lugar para el búho.

## No cobrados: auditoría y reforma (2026-12-05)

Plan en [NO_COBRADOS_PLAN.md](../03-features/NO_COBRADOS_PLAN.md). Los pedidos de los períodos de prueba figuran como deuda: no hay fecha de corte, y la única forma de sacarlos es tildarlos cobrados (que cambia los balances).

- [x] Fase 1: migración 0089 (`receivable_writeoffs`, `receivable_writeoff_reasons` con cinco motivos, `site_receivable_settings`). Sin permiso nuevo: da de baja quien cobra.
- [x] Fase 2: una sola definición (`receivables-sql.ts`: `owingSql`, `dueSql`, `receivableSql`, `owedMinorSql`) para Por cobrar, la deuda de Clientes, la ficha, el asistente y el Excel del cierre; la alerta del inicio usa `owingSql` con su ventana. Sin borradores; Stock fuera en todas; en un pago dividido, lo que falta (`orderTotalMinor` y `totalMinor`).
- [x] Fase 3: `POST /api/v1/receivables/write-offs` (pedidos, cliente, período o `upToCycleId`; `preview`), `DELETE …/write-offs/:id`, `GET …/write-offs`. Con `orders.edit`; un registro de auditoría por pedido (`receivable.written_off`, `receivable.restored`). Por cliente, período o "hasta", sólo períodos cerrados; la fecha de corte no limita lo que se da de baja.
- [x] Fase 4: Por cobrar con "Por período" (totales, filtro, "Dar de baja este período" / "y los anteriores"), "Dar de baja" por pedido y cliente, deuda vieja en rojo, pestaña "Dados de baja" con "Volver a Por cobrar".
- [x] Fase 5: Panel de control → Cobros (`/app/ajustes/cobros`, `GET/PUT /api/v1/receivables/settings`, motivos en `/api/v1/receivables/reasons`): contar desde, cuándo pasa a deuda (al cierre o N días después de la entrega), aviso del inicio (días y efectivo), deuda vieja, mensaje de WhatsApp, motivos. De la ciudad elegida arriba o "todas las ciudades".
- [ ] Sacar los períodos de prueba en producción: Cobros → "Contar la deuda desde" el primer período real, o Por cobrar → "y los anteriores" sobre el último de prueba con el motivo "Período de prueba". Lo decide quien opera.
- [x] Decisiones (§6 del plan): la baja vale para todos; fecha de corte y baja; da de baja quien cobra; los borradores no son deuda.

## Etiquetas: el stock con nombre, sin fecha de elaboración (2026-12-04)

- [x] La vertical de la vianda vendida del stock se hace como un Intuitivo: el tamaño y el nombre de quien la compra, sin fecha (se la había agregado el 2026-11-28). En el generador el grupo se llama "Cristian · 250 Kcal · stock". Se quitó `date` de `ProductionLabel` y su estilo.

## Pedidos: con "Ordenar por entrega", las páginas vienen por fecha de entrega (2026-12-04)

- [x] Al bajar, la lista traía pedidos de un día anterior y los ponía arriba de todo (Valle: se veía el jueves 3 y, al cargar más, aparecía el miércoles 2 encima).
  - Causa: el servidor paginaba por fecha de carga (lo más nuevo primero) y la pantalla agrupaba por fecha de entrega, de la más temprana a la más tardía. Un pedido cargado antes pero con entrega más temprana caía en una página posterior.
  - `GET /api/v1/orders?sort=delivery`: ordena por fecha de entrega (la más temprana primero) y, dentro del día, por carga; el cursor sigue ese mismo orden. La lista lo pide con "Ordenar por entrega" tildado; destildado, como siempre. Cambiar la tilde vuelve a cargar la lista.
  - Así cada página sólo agrega días al final (o completa el último día que se estaba mostrando).

## Pedidos: la lista se carga sola al bajar, y "No volver a mostrar" en los repetidos (2026-12-03)

- [x] Al llegar al final de la lista de Pedidos se piden los 30 siguientes sin tocar nada, y así hasta el último (como en Clientes). Escucha el scroll de la página o de la tabla, no un IntersectionObserver. Una página a la vez; si cambia el filtro mientras llega, se descarta. El botón "Cargar más" queda, y dice "Cargando…" mientras tanto.
- [x] "No volver a mostrar" en cada grupo de "Pedidos repetidos en el período": esconde la alerta de ese grupo y de ningún otro. La clave sale de los pedidos del grupo (`duplicateGroupKey`): si se le suma otro pedido igual, o aparece otro cliente con repetidos, vuelve a avisar. Por persona, guardado como tarjeta del feed escondida (`feed_card_states`, sin migración) y en el navegador para quien no tiene el feed. La tarjeta "clientes con pedidos repetidos" del inicio tampoco cuenta el grupo escondido.

## Mendoza: ubicar domicilios de Luján, y mover a otro período (2026-11-30)

- [x] Ubicar domicilios en Mendoza: los de Luján de Cuyo salían en Godoy Cruz.
  - Causa: Georef buscaba sólo en el departamento del origen de la ciudad (Godoy Cruz); la misma calle y altura en Godoy Cruz salía sola y segura (95 %), y se aceptaba sin revisión. Google y OpenStreetMap recibían la "Referencia de la ciudad" en vez de la ciudad cargada en el domicilio.
  - Georef, en una ciudad de un solo origen, busca en toda la provincia dentro del radio. Si la dirección, la ciudad del domicilio o la zona nombran un departamento o una localidad ("Luján" → Luján de Cuyo), sólo ofrece lo de ahí; si ahí no la tiene, sigue con el buscador siguiente.
  - Sin nada que diga el departamento, la misma calle en dos vecinos va a revisión en vez de aceptarse sola.
  - La pista de ciudad pasa a ser la del domicilio antes que la "Referencia de la ciudad". Google suma esa ciudad a la búsqueda si la dirección no la nombra.
- [x] Segunda vuelta (2026-11-30), probada contra Georef real con direcciones inventadas y origen en Godoy Cruz:
  - Las localidades que no son departamento ("Chacras de Coria", "Vistalba", "Perdriel", "Mayor Drummond") se reconocen: Georef `/localidades` dice su departamento (Luján de Cuyo).
  - Las abreviaturas de Georef ("GRL", "TTE CNL", "J M") ya no impiden la coincidencia exacta: "Viamonte 3500, Chacras de Coria" sale segura en Luján.
  - Google (si hay clave de Maps) suma la ciudad del domicilio o, si no hay, el nombre de la zona cuando es un lugar ("Luján"; "Zona Sur" no).
- [ ] Revisar los domicilios de Luján ya ubicados en Godoy Cruz: se corrigen volviendo a ubicarlos desde la ficha del cliente.
- [x] Stock con nombre en Cocina: la vianda del stock vendida con el nombre de quien la compra sale en "Especiales" como un Intuitivo ("250 Santi Creide" · "Menú Nuevo Keto · stock Noviembre 4 (ya cocinado)"), en "Copiar especiales", y en la planilla exportada (hoja "Del stock con nombre", WhatsApp e impresión). No suma a lo que se cocina ni a los platos. `kitchenSummary.namedStock`.
- [x] "Mover al período anterior" pasa a "Mover a otro período": un modal para elegir el período (hacia atrás o adelante, entre los que tienen menú para la ciudad del pedido), vista previa con día y total, aviso si son más de dos períodos atrás y reabrir si está cerrado. `POST /api/v1/orders/:id/period` (`cycleId`, `preview`), que devuelve `periodsBack`. `/previous-period` queda y usa lo mismo.

## Estado del sistema 2: uso, errores y diagnóstico (2026-11-28)

Plan: `docs/03-features/MONITOREO_PLAN.md`. Restricción: no sumar invocaciones de Vercel.

- [ ] Fase 1: tarjetas de diagnóstico (migraciones y semillas pendientes, versión web/API, Supabase pausado, integraciones) y medición sólo con la pantalla a la vista.
- [ ] Fase 2: `request_stats_hourly`, peticiones por hora y grupo, proyección del mes contra el límite de Vercel, rutas más pedidas y más lentas, usuarios activos.
- [ ] Fase 3: errores agrupados con "resuelto", errores de la web y buscador por número de solicitud.
- [ ] Fase 4: `cron_runs`, pruebas a mano (`system.manage`) y alertas por mail.

## Hoja de ruta desde Pedidos, minisites, UI y login nuevo (2026-11-28)

Plan: `docs/03-features/HOJA_DE_RUTA_COCINA_LOGIN_PLAN.md`.

- [x] Login: la imagen de las hojas de Verdeo, girada 90°, reemplaza los círculos del lado derecho.
- [x] Pedidos: en la cabecera de cada día, "Gestionar hoja de ruta" (hoy) o "Ver hoja de ruta" (días pasados, directo a la hoja; con varias, "Ver hojas de ruta (n)" a la lista de ese día). Los días futuros no llevan enlace.
  - `GET /api/v1/delivery/routes?from=&to=`: un pedido por carga de la lista, con los días a la vista. `listRoutes` ya no lee todas las paradas de la base, sólo las de esas hojas.
  - Rutas acepta `?ruta=<id>` (abre la hoja; si es vieja, muestra las anteriores) y `?fecha=<día>` (sólo las de ese día, con "Ver todas").
- [ ] Correcciones de UI:
  - teléfonos con código de área desconocido;
  - "Intuitivo" en la lista de Pedidos;
  - anchos de columna en pantalla ancha.
- [ ] Minisite del repartidor, fase A: encabezado fijo, próxima parada destacada, "Avisar que voy" antes de llegar, hechas plegadas, confirmar "No se pudo entregar".
- [ ] Minisite del repartidor, fase B: reabrir parada y avisos persistidos.
- [ ] Login nuevo: Google principal, contraseña secundaria, recuperación al final.
- [ ] Minisite de cocina (sólo plan; decisiones abiertas en el documento).

## Tags personalizables y stock con nombre (2026-11-28)

Plan: `docs/03-features/TAGS_Y_STOCK_CON_NOMBRE_PLAN.md`.

- [x] Migración 0088: `tags`, `tag_sites`, `customer_tags`, `order_tags` y `order_items.name_label`. Trae "Sin semillas".
- [x] Ajustes → Tags: nombre, color, se aplica a (clientes, pedidos o ambos), ciudades, cómo sale en cada planilla (no sale, al final del nombre o columna con ☐) y archivar.
- [x] Pills en la ficha del pedido y del cliente (con "+ Tag" y ×) y en la lista de pedidos. El tag del cliente marca todos sus pedidos, calculado al leer.
- [x] Planillas según el modo de cada tag:
  - **Producción** (Excel, PDF y WhatsApp): una lista por tag con sus pedidos, con ☐ si lo pide; "al final del nombre" va pegado al cliente en Intuitivos y excepciones.
  - **Planilla de pedidos**, hojas "Pedidos" y "Reparto": el tag al final del nombre o una columna con ☐ al final (en "Pedidos", en el primer renglón del pedido; en "Reparto", en cada bulto).
- [x] Stock con nombre: la vianda del stock vendida lleva etiqueta con el nombre de quien la compra.
  - En el generador, una vertical por pedido, siempre a la vista: el tamaño (250 Kcal), el nombre y la fecha de la tanda ("Cristian · 250 Kcal · 26-11"). Sin la variedad ni el período del lote (2026-11-28).
  - En la hoja "Reparto", la variedad lleva el nombre y va en negrita y cursiva, como un Intuitivo.
  - Se desmarca por ítem en la ficha del pedido (`PATCH /api/v1/orders/:id/items/:itemId/name-label`).
  - No se cocina de nuevo ni sale en las etiquetas de platos.
- [ ] Revisar: editar los ítems de un pedido vuelve a marcar "etiqueta con nombre" (el ítem se reescribe con el valor por defecto).

## Fecha de elaboración: el jueves del período (2026-11-25)

- [x] El generador de etiquetas propone como fecha de elaboración el jueves del período elegido (antes, hoy): el primero desde la apertura, en días de la operación (`periodProductionDate`).
- [x] Parametrizable: día de la semana y desfase de −1 a 4 semanas en `label_settings` (migración 0087, `productionWeekday` / `productionWeekOffset` en `/api/v1/label-settings`), editables en el generador con `production.generate`.
- [x] Cambiada a mano, la fecha queda la elegida aunque se cambie de período; "Usar la del período" vuelve a la calculada.

## Sacar Mensajes y Avisos del menú (2026-11-25)

- [x] La sección "Mensajería" (Mensajes y Avisos) sale del menú lateral. Las pantallas siguen en `/app/mensajes` y `/app/avisos`; no se borra nada.

## Llenar la última hoja con Keto 250 (2026-11-25)

- [x] Etiquetas → Sueltas: "Llenar la última hoja con" ofrece Keto 400 o Keto 250 (`FILLER_SIZES`, `fillerLabels(count, size)`). Sigue siendo suelta: no se anota como impresa.

## Mover un pedido al período anterior (2026-11-23)

- [x] Ficha del pedido → "Mover al período anterior" (`POST /api/v1/orders/:id/previous-period`, con `preview`). Con dos períodos abiertos, los pedidos nuevos caían en el último aunque fueran para un reparto pendiente del anterior. Sólo un período atrás (el de `open_at` inmediatamente anterior); misma variedad en el menú de ese período (el de la ciudad o el general), su precio, uno de sus días de reparto; conserva número, ciudad, cliente, domicilio, cobro y lote de stock. Pago dividido: la última parte absorbe la diferencia. Auditado como `order.moved_period`.
- [x] Arreglo (2026-11-24): un pedido que se llevaba lo último de un stock no se podía mover ("Del stock de … quedan 0"): el chequeo contaba su propia vianda como vendida. Ahora la excluye, como al editar.
- [x] Si el anterior está cerrado, la vista previa devuelve `closed` y la ficha ofrece reabrirlo (sólo con `production.generate`).

## Menos consultas automáticas: la cuenta de Vercel se pausó (2026-11-20)

- [x] La cuenta gratis de Vercel se pausó por pasar 1.000.000 de invocaciones de funciones (1,27 M), CPU y solicitudes al CDN, todo de `verdeo-monorepo-api`. Causa: las consultas automáticas del chat interno (cada 5 s a la vista y 30 s escondida, más la presencia cada 30 s) con varias pestañas abiertas todo el día.
- [x] `pollWhileVisible` (`apps/web/src/lib/chat.ts`): chat (dock y página) cada 30 s y nada con la pestaña escondida; al volver se pone al día enseguida. Bandeja de mensajes: conversaciones cada 30 s, la conversación abierta cada 15 s, también sólo a la vista. Presencia: latido cada 2 min y desconectado a los 6 min (antes 30 s y 90 s).
- [x] CORS con `maxAge` de 2 h: la web y la API están en dominios distintos y cada consulta lleva `x-verdeo-site`, así que el navegador mandaba un OPTIONS antes; sin `maxAge` Chrome lo guarda 5 s y casi cada consulta costaba dos invocaciones.
- [x] La sesión anota "visto por última vez" como mucho cada 5 minutos (`SESSION_TOUCH_INTERVAL_MS`), no en cada consulta: era una escritura en la base por llamada a la API.
- [x] El chat pide la presencia de los compañeros como mucho cada 2 minutos (`PRESENCE_REFRESH_MS`, el ritmo del latido), no en cada vuelta de 30 s: de dos consultas por vuelta a poco más de una.
- [ ] Revisar el uso en Vercel → Usage una semana después del cambio. Pendiente aparte: qué causó el pico de ~200.000 invocaciones del 26-oct.

## Reabrir un período cerrado (2026-11-19)

- [x] Cocina → Cierre de pedidos: "Reabrir período" en un período cerrado (pide confirmación). Usa el `POST /api/v1/production/:cycleId/closed` con `closed: false`, que ya existía y se audita como `sales_cycle.reopened`, pero no tenía botón. Lo que pasó al stock de períodos anteriores al cerrar se queda ahí; volver a cerrar no lo duplica.

## Zona automática, editar fechas en la lista y especiales para WhatsApp (2026-11-18)

- [x] La Zona del pedido puede salir de la zona del domicilio, por ciudad (Panel de control → Reparto, "La Zona del pedido es la zona del domicilio"; migración 0086, que la prende en Valle y Mendoza). Prendido: en Nuevo pedido el campo Zona se completa al elegir el cliente o la "Zona del domicilio"; el servidor la completa en cualquier alta sin Zona escrita (importador incluido) y, al cambiar de domicilio, la Zona lo sigue salvo que se haya escrito otra a mano.
- [x] Columna opcional "Editar fechas", al lado de "Entrega": un desplegable con los días de reparto de la ciudad de cada pedido y un tilde para cambiar varios juntos. Cada cambio va por el PATCH del pedido; uno que falla se nombra y no frena a los demás. Sin ciudad elegida arriba, el desplegable queda deshabilitado.
- [x] Cocina → Especiales: "Copiar especiales" copia el texto para WhatsApp (tamaño y cliente, un plato por renglón, renglón en blanco entre especiales) sin la sangría de las viñetas, que llegaba como espacios adelante de cada plato. La lista de la pantalla ya no tiene viñetas.
- [x] Informe del período, hoja "Reparto": el nombre de un especial va en negrita y cursiva (era sólo negrita). El centrado de nombre y porción ya estaba; ahora tiene test.
- [ ] Salida y llegada fijas por ciudad (Córdoba: Mariano Fragueiro 3160; Buenos Aires: Miller 2103; Mendoza: link de Maps): ya se cargan en Panel de control → Reparto, es dato y no código. Cargarlas en producción.
- [x] Los tests de lotes de `carry-over.test.ts` dependían de la fecha real y fallaban desde el 18/11: fijan la fecha de JavaScript.

## Zona del domicilio en Pedidos y etiquetas (2026-11-18)

- [x] La columna Zona de Pedidos salía en "—" en Valle. Leía la "Zona" escrita en el pedido y, si no había, el texto libre viejo del domicilio (`operational_zone`), que en Valle está vacío: ahí la zona es la zona geográfica del domicilio (Neuquén Centro, Plottier…), asignada al importar la base. Ahora, sin "Zona" escrita, se muestra la zona geográfica del domicilio, y el texto viejo sólo si no tuviera. Misma regla en la planilla del período, el Excel de pedidos, la variable `{{ reparto.zona }}` de los mensajes, las etiquetas y sus filtros "por zona".

## Fechas en DD/MM/AAAA HH:MM en toda la app (2026-11-17)

- [x] Los campos de fecha y hora del navegador (`type="date"`, `datetime-local`, `time`) mostraban el formato del idioma de Windows o del navegador: en uno en inglés, "11/22/2026 09:57 AM". Se reemplazaron los 16 por campos propios (`components/DateInputs.tsx`) que siempre se escriben y se leen DD/MM/AAAA HH:MM, 24 horas, con un botón que abre el calendario del navegador. El valor que se manda no cambió. Están en: fechas de la semana (Menús), entrega (alta y edición del pedido), repartos, etiquetas, Cocina, Calendario, Estadísticas, novedades y hora de salida de la ruta.
- [x] Los textos de fecha y hora en números (historial, auditoría, mensajes, usuarios, sistema, planilla de cocina, copias de seguridad, enlace de ruta, clientes) pasan a DD/MM/AAAA HH:MM, con el año entero y sin segundos. Los que dicen el mes en letras ("22 nov 2026") quedan como están.
- [x] El Excel de clientes: Alta y Última modificación en DD/MM/AAAA (eran AAAA-MM-DD). El CSV de pedidos sigue en ISO (`creado_en_utc`): es para procesar, no para leer.

## Borradores fuera de las viandas del reparto, Intuitivo sin máximo, teléfono en los mails (2026-11-17)

- [x] Borradores y producción: el resumen de Cocina, la planilla del período, las etiquetas, el excedente y las fotos de producción ya contaban sólo confirmados, listos y entregados. Lo que sumaba borradores eran las viandas por variedad de cada reparto (Producción y reparto → Repartos): ahora cuentan lo mismo que Cocina. Los borradores siguen en el reparto, con el aviso "N en borrador".
- [x] Intuitivo sin máximo de platos por menú (era 15 por ciudad, configurable hasta 50): ni el servidor, ni el alta, ni la edición, ni el formulario público lo cortan. Sigue el mínimo de platos del tamaño. El campo "Máximo de platos" sale de Ajustes → Catálogo; la columna `intuitivo_max_dishes` queda sin uso.
- [x] Importar emails: si el mail no trae "Celular:" (o lo que dice no es un número), se toma un teléfono escrito en cualquier parte del mail: primero uno con etiqueta ("Tel:", "WhatsApp", "Cel", "Móvil", "Contacto"), si no, el primero suelto que tenga código de área (10 a 13 dígitos; no toma fechas, precios, alturas ni CUIT). Vale para pegar emails y para el correo entrante.
- [x] Importar emails: "Vegetariano" deja de tomarse como Real; va a la variedad Vegetariano por su nombre. "Vegan" sigue siendo Real. Si Vegetariano no está publicado en ese tamaño, elige una persona.
- [x] Corregido de paso: con "Celular:", "Dirección de entrega:" o "Barrio:" vacíos, el lector tomaba el renglón siguiente como valor (un celular vacío daba la dirección como teléfono).
- [ ] Ojo en el alta: Enter en un campo envía con "Guardar y confirmar" (es a propósito, para quien confirma siempre). Si se quiere que Enter guarde como borrador, es un cambio de una línea.

## Pago dividido y borrar varios pedidos (2026-11-17)

- [x] Pago dividido: parte en un medio y el resto en otro ("Efectivo + Transferencia"). Se elige en el alta ("Dividido") o desde el medio de pago de la lista ("Dividido…", que abre una ventana con el monto de la primera parte; la segunda es lo que falta). Tabla `order_payment_parts` (migración 0085); la última parte se lleva lo que falta del total, también cuando el total cambia (si su monto cambia, su tilde se va).
- [x] Doble tilde de cobrado: en la columna "Cobrado" cada parte tiene el suyo, con su confirmación. El pedido queda cobrado (`orders.paid_at`) cuando lo están todas, así que Por cobrar, Estadísticas y los informes siguen igual. La parte en efectivo no se da por cobrada sola al pasar el día de entrega: se tilda, o la tilda quien reparte al confirmar el cobro desde su enlace.
- [x] Quien reparte cobra sólo la parte en efectivo (hoja del enlace, mensaje y CSV de la ruta); el total de la ruta y el "Total efectivo" del día suman cada parte de su lado.
- [x] Volver a un solo medio desde el selector borra las partes; editar otra cosa del pedido no las toca.
- [x] Borrar varios pedidos: en la lista, quien tiene el permiso de eliminar ve un tilde por pedido y uno en el encabezado para todos los que se ven (en el teléfono, en cada tarjeta). Arriba aparece "N pedidos tildados" con "Eliminar" y "Destildar". Un solo motivo para todos, opcional como al borrar uno; todo o nada, y un evento de auditoría por pedido con el motivo.
- [ ] Pago dividido en el Excel de pedidos, el informe del período y el de cierre: hoy muestran el medio como "Efectivo + Transferencia" y el tilde del pedido, sin el detalle por parte.

## Fechas propias de cada ciudad (2026-11-16)

- [x] La semana se crea con una apertura, un parcial de cocina y un cierre que valen para todas las ciudades. Al editar la semana de una ciudad, esas fechas ahora se pueden cambiar y quedan como propias de esa ciudad (tabla `sales_cycle_site_dates`, migración 0084): lo que no se cambió sigue a la semana, y una fecha que vuelve a coincidir con la de la semana deja de ser propia. El nombre sigue siendo uno solo.
- [x] Aviso en la ciudad: "Una o más fechas de Valle difieren de las demás ciudades: parcial de cocina." En la semana general se avisa qué ciudades tienen fechas propias; cambiarla no se las pisa, y no deja guardar si dejaría las fechas de una ciudad fuera de orden.
- [x] Usan las fechas de la ciudad: la venta (qué semana está abierta en el formulario y en Nuevo pedido), el día de reparto por defecto, el bloqueo de cambios después del cierre, el vencimiento del stock de un pedido cancelado y el calendario (con una ciudad elegida, las suyas; con todas, las de la semana y aparte las de cada ciudad distinta).
- [ ] Siguen con las de la semana: la lista de períodos, las estadísticas y el vencimiento de lo que pasa al stock al cerrar el período.

## Planilla de reparto (2026-11-15)

- [x] Hoja "Reparto" del informe del período: Nombre y Pedido (la porción) centrados; el nombre de un Especial (Intuitivo), en negrita.
- [x] Sale la columna "Barrio" (el barrio sigue en el mensaje de la ruta y en el CSV). En su lugar, antes de "Zona", una columna "Notas de horario" en blanco para anotar a mano.
- [ ] Llenar "Notas de horario" desde el sistema (por ahora queda vacía, a pedido).

## Stock y planilla de producción (2026-11-14)

- [x] Un pedido enviado a stock (cancelado con "pasar a stock") sigue contando en la producción de su período, como "Stock (era de …)": se cocina igual. Venderlo desde el lote no lo suma ni lo resta. Las etiquetas no lo llevan.
- [x] Cerrar un período congela su planilla de producción (por ciudad y la de todas): se guarda en `kitchen_sheets` con formato `cierre` y se muestra mientras siga cerrado. Reabrir la recalcula; volver a cerrar la congela de nuevo. Un período cerrado antes de esto se congela la primera vez que se mira.
- [x] "Sale del stock" ya no dice que no hay nada cuando hay pedidos enviados a stock o lotes de períodos anteriores: los cuenta y manda a "Ya cocinado".
- [x] Pedidos → Stock disponible: "Quitar" da de baja lo que queda de un renglón (lote o stock del período), con motivo en el historial. No se borra, para que las cuentas sigan cerrando.

## Seguimiento del script de correo (2026-11-11)

- [x] El script reporta cada corrida a `POST /api/v1/inbound/run`, firmado como los mails: enseguida si mandó o falló algo, si no cada 30 minutos (no despierta la base cada 5). Tabla `inbound_email_runs` (migración 0083), 30 días.
- [x] Los rechazos de firma y de formato se cuentan por motivo en `inbound_email_rejections`: una fila por motivo, no por intento.
- [x] Estado del sistema → Correo entrante: semáforo (Al día, Con errores, Sin señal a los 70 minutos, Sin reportes), qué hacer, totales de 24 horas y las últimas 20 corridas. Aviso en el tablero con `audit.read`.
- [x] El script mira mail por mail lo llegado desde la corrida anterior: un pedido en una conversación ya etiquetada no se mandaba nunca.
- [ ] Pegar `Code.gs` versión 2026-11-11 en Apps Script y correr la migración 0083 en producción.

## Búsqueda de direcciones limitada a la ciudad (2026-11-10)

- [x] Ningún camino ofrece direcciones fuera del área de la ciudad; si no se sabe dónde queda, no se ofrece nada y se dice qué cargar.
- [x] "Referencia de la ciudad" admite una región: localidades separadas por `;`, 15 km alrededor de cada una, y Georef busca en cada departamento. Valle se carga con la migración 0082.
- [x] Sin origen ni referencia, el área sale del nombre de las zonas (`GeorefPlaceFinder`), salteando los nombres que existen en más de una provincia.
- [x] Celular: los resultados de "Ubicar dirección" ya no ensanchan la página.
- [x] (2026-11-11) Plottier y General Roca no se ubicaban: Georef devolvía diez resultados por departamento y Neuquén capital los ocupaba todos, y en Plottier Georef casi no tiene alturas (7 % de las cuadras; Roca, 33 %). Ahora: hasta 100 por departamento sin repetidos; la localidad del domicilio se reconoce en la dirección, la línea 2, la ciudad o la zona ("Roca", "Fernández Oro") y se busca sólo ahí, con Georef por nombre de localidad y OpenStreetMap en 15 km a su alrededor; sin localidad, se suman los de OpenStreetMap como opciones.

## Calendario 2 (plan, 2026-11-06) — [plan](../03-features/CALENDARIO_PLAN.md)

Volver a tener un calendario de verdad: Día · Semana · Mes · Agenda en todos los tamaños, con recordatorios, la franja de cada semana enlazada a su período, repartos, pedidos a entregar y feriados. Librería propuesta: FullCalendar 7.1.3 (plan B Schedule-X).

- [x] Acceso desde la barra (2026-11-10): tocar la fecha y hora abre `/app/calendario`, que por ahora es la agenda actual. Sin segundero; hora y clima a 40 px como el resto de la barra.
- [ ] Fase 0: prueba de la librería (peso, temas, 375/768/1440). No va a producción.
- [ ] Fase 1: endpoint `/api/v1/calendar/overview` y las cuatro vistas con recordatorios, cierres, parciales y la franja del período.
- [ ] Fase 2: repartos, pedidos a entregar y feriados, con chips de filtro.
- [ ] Fase 3: mover y editar recordatorios; Hecho del feed = Hecho del recordatorio; enlaces al día exacto.
- [ ] Fase 4 (opcional, con migración): hora y repetición semanal.

## Pulido de UI del panel (2026-10-31) — [auditoría](../03-features/AUDITORIA_UI_2026-10-31.md)

Auditoría de 40 pantallas en celular, tablet y escritorio. Sin scroll horizontal en ninguna; lo que falta es pulido.

Aplicado el 2026-11-06 (ver "Estado" al final de la auditoría). Se midió de nuevo con la base de prueba local en 375, 768 y 1440 px.

- [x] Contraste: `--db-muted` de 52–62 % a 70–74 % en los 11 temas.
- [x] Barra superior: Ciudad y Estado se tocan en toda su caja de 40 px, avatar y botones de 40 px, etiquetas de 11 px; en tablet, sin nombre ni reloj. La fecha con mayúscula sólo al principio ("Viernes, 6 de noviembre").
- [x] Cocina en celular: un botón por renglón sin partir el texto; "Cerrar período" en rojo. (Nuevo pedido ya no tiene esos botones: es un diálogo.)
- [x] El búho no tapa la última tarjeta: el contenido deja lugar para la barra y el búho.
- [x] Encabezado único: Clientes pasó a `dashboard-kicker` + título como las demás. Las otras pantallas con `eyebrow` son las de error a pantalla completa y las públicas, que quedan así.
- [x] Detalle de pedido en celular: "← Pedidos" en vez de "Volver a Ver pedidos", y las acciones en dos columnas. No se pasaron a "···": "Ubicar dirección" tiene su propio estado y conviene a la vista.
- [x] Detalles: "Períodos" con tilde, Pedidos en tablet sin WhatsApp ni Entrega, Stock disponible vacío en una línea ("sin stock"), un solo `h1` en `/app/ia` y uno (oculto) en el tablero de celular, gráfico con uno o dos días como números, encabezado de Estadísticas más corto, títulos de Ayuda y plegables de Clientes de 40 px, campos de archivo con nombre, textos de 11 px o más (chips, barra de abajo, usuario).
- [ ] Quedan: puntos del carrusel de Estadísticas (9 px; se pueden deslizar) y las casillas de 13 px de las listas.

## Movimiento: GSAP, Lenis y React Bits (2026-10-31) — [plan](../03-features/MOVIMIENTO_PLAN.md)

Animaciones en el sitio público y en el panel, empezando por el público. Siempre respetando "reducir movimiento" y con carga aparte.

- [x] Fase 1: portada pública. Scroll suave (Lenis, sólo rueda), enlaces del menú que deslizan hasta la sección, entrada del primer bloque y de cada sección al aparecer (GSAP).
- [ ] Fase 2: panel, sin Lenis. Elegir pantallas y efectos (búho, Estadísticas, tablero).

## Stock como pedido y períodos automáticos (plan, 2026-10-30) — [plan](../03-features/STOCK_COMO_PEDIDO_PLAN.md)

El stock vive en cuatro lugares con reglas distintas y confunde. La idea: el stock es un pedido sin cliente ni valor, venderlo es pasar viandas a un pedido de cliente, y los períodos se crean solos para poder pasar pedidos a la semana siguiente. Decisiones tomadas el 2026-10-30 (sección 8): sin coeficiente, stock siempre a mano, período automático vacío, stock como pedido con "Sin pago". El plan se trajo a `main` el 2026-11-01 para empezar por la fase 0.

- [ ] Fase 0: forma de pago "Sin pago" (total 0, motivo, fuera de la contabilidad; prueba, regalo, compensación).
  - [x] Migración 0078: el medio de pago `sin_pago` ("Sin pago", no efectivo). Probada en `migrations.test.ts`.
  - [ ] Correr 0078 en producción (antes que el código).
  - [ ] Código: total 0, motivo, fuera de Por cobrar, deudores y cobros; sin tilde de cobrado; no se ofrece en el pedido público.
- [ ] Fase 1: períodos automáticos (en curso + siguiente), el menú elige el período.
- [ ] Fase 2: pasar un pedido a la semana siguiente ("¿ya está cocinado?").
- [ ] Fase 3: pedido de stock (uno por ciudad y período, cliente de sistema, "Sin pago"); se elimina el coeficiente.
- [ ] Fase 4: vender del stock desde los pedidos de stock; pasar un pedido no cobrado a stock.
- [ ] Fase 5: pasar el stock, las bajas y los lotes existentes a pedidos de stock.
- [ ] Fase 6: contraer (borrar las tablas viejas). Reemplaza a la contracción de stock por ciudad.

## Stock por ciudad (2026-10-29) — [plan](../03-features/STOCK_POR_CIUDAD_PLAN.md)

El stock del período y sus bajas eran sólo por período: lo cargado en una ciudad aparecía, se cocinaba y se vendía en las otras.

- [x] Migración 0077 (expandir): `operating_site_id` en `production_stock` y `surplus_writeoffs`, lo existente asignado por la regla del cierre, índice único con la ciudad. Probada en `migrations.test.ts`.
- [x] Correr 0077 en producción (antes que el código). Corrida el 2026-10-30; el código salió después.
- [x] Código: stock, bajas, disponible, venta del stock, resumen de cocina y cierre por ciudad; con "Todas las ciudades" se ve la suma y no se edita. Lo que la cocina hizo de más sin ser stock de nadie va a la ciudad que más vendió esa variedad (con una ciudad, igual que antes).
- [ ] Contraer: `NOT NULL` en las dos columnas (la 0078 terminó siendo "Sin pago").

## El búho en el Workbench de IA (2026-10-30) — [plan](../03-features/BUHO_WORKBENCH_PLAN.md)

El Workbench pasa de herramienta de administración a mesa de trabajo con IA, con el búho al centro: analizar mensajes pegados, copiar la respuesta con un clic, preguntar sobre la operación y armar el análisis del período con prompts maestros. Decisiones tomadas (sección 6 del plan).

- [x] Fase 1: pantalla nueva (búho en tres estados, diálogo para pegar, conversación, copiar); 22 modos en cuatro grupos; el editor actual pasa a "Prompts maestros". El Workbench se abre con `ai.use`.
- [x] Fase 2: resumen de datos del período para el búho (`assistant-context.ts`), sin datos personales y con el mismo permiso que cada pantalla; tope de 150 consultas por persona y por día.
- [x] Fase 3: el búho del Workbench responde preguntas de uso con los artículos. El búho sigue también en el botón de Ayuda (se había sacado por error; vuelve el 2026-10-31).
- [ ] Fase 4: herramientas (tool calling) e historial, si se piden.

## Stock disponible en Pedidos (2026-10-30)

Para ver el stock había que ir a Cocina.

- [x] Panel "Stock disponible" arriba de la lista de Pedidos (`StockAvailablePanel`): lo que queda del período y los lotes de períodos anteriores de la ciudad elegida, los que vencen en tres días o menos primero y resaltados. Cerrado es un renglón con el total; se recuerda abierto o cerrado por navegador. Sólo para mirar.
- [x] "Vender" en cada renglón abre Nuevo pedido con la variedad y "Sale del stock" marcado (del período) o una vianda del lote (de un período anterior).
- [x] Permisos: el disponible del período (`GET /production/:cycleId/surplus`) y los lotes también los lee `orders.read`; "Sale del stock" se ofrece a quien carga pedidos. Las bajas siguen pidiendo `production.adjust_surplus`.

## V1.0 - Estabilización y seguridad (desde 2026-10-29) — [análisis](../07-operations/ESTABILIZACION_V1.md)

Sprint 1 y MVP cerrados: la versión 1.0 corre en producción. Esta etapa prioriza no romper el trabajo de quien usa el sistema y no perder datos.

- [ ] Orden de despliegue: la migración en producción antes que el código que la usa (commit de migración aparte, se pushea solo).
- [ ] Doble factor en GitHub, Vercel, Neon, Supabase, Resend y el correo del responsable.
- [ ] Protección de `main` en GitHub: CI obligatorio, sin force push.
- [ ] Límite de intentos en login, acceso por correo del portal, encuestas abiertas y asistente (`RATE_LIMITED` existe y no se usa).
- [ ] Alarma de migración pendiente en Estado del sistema y en el keep-alive.
- [ ] Volcado nocturno cifrado (`pg_dump` + `age`) fuera de Neon, 30 diarios y 12 mensuales.
- [ ] Anotar la ventana de restauración (PITR) del plan de Neon y acordar RPO/RTO.
- [ ] Primer simulacro de restauración en una rama de Neon, anotado.
- [ ] Despliegue desde el CI: chequeo → rama de respaldo → migración → deploy hook de Vercel → semillas.
- [ ] Usuarios de base separados (la app sin permisos de esquema; migraciones con otro usuario).
- [ ] `audit_mirror` en Supabase con clave de servicio y política cerrada.
- [ ] Rotar secretos expuestos alguna vez.
- [ ] Dependabot o Renovate y `pnpm audit` en el CI (sólo aviso).
- [ ] Revisar permisos y sacar cuentas de prueba de producción; limpiar datos de prueba antes de abrir.

## P0 - Foundation

- [x] Scaffold monorepo.
- [x] Neon + Drizzle migrations.
- [x] Config/env.
- [x] Auth.
- [x] RBAC.
- [x] Audit Core.
- [x] Error model.
- [x] Observability.

## P0 - CRM

- [x] Customer CRUD.
- [x] CustomerIdentity.
- [x] CustomerAddress.
- [x] Preferences/restrictions.
- [x] Geocoding.
- [x] Merge (fusión con lápida, candidatos por nombre/contacto archivado, auditada — ver
      CRM_IMPLEMENTATION.md "As built (fusión, sin reversa)").
- [ ] Unmerge — bloqueado: hace falta una tabla de linaje por relación, hoy sólo se guarda a dónde
      fue la ficha, no de dónde vino cada pedido.
- [ ] Preview de conflictos antes de fusionar.

## P0 - Catalog

- [x] Product families.
- [x] 250/400 variants.
- [x] Weekly Menu.
- [x] Intuitivo (as built: familia `COMPOSABLE` de nombre fijo por el sistema, ver
      WEEKLY_MENU_AND_PRODUCTION.md — más el interruptor `menu_catalog_settings`).
- [x] Price snapshots.

## P0 - Orders

- [x] SalesCycle.
- [x] Draft.
- [x] Confirm.
- [x] Edit/audit.
- [x] Cancel/reprogram.
- [x] Public number.
- [ ] Availability windows.
- [x] Filtered order log by status, zone, customer, and date range.
- [x] Visible order status history.
- [x] Audited order editing with reason.
- [x] CSV export and Excel adapter (`GET /orders/export?format=csv|xlsx`; la planilla trae
      Pedidos, Conciliado y Por zona).
- [x] Ocultar apellidos en pantalla y en la exportación (`maskSurnames=1`).
- [x] Eliminar clientes: borra el que no tiene pedidos, archiva el que sí.
- [x] Ordenar la lista por cualquier columna.
- [x] Un solo formato de fecha en toda la aplicación (`lib/dates.ts`), con nombre de mes.
- [x] Estados de cliente en castellano y elegidos de una lista, no escritos a mano.
- [x] La fila de la cola muestra su estado en la forma, no sólo en una columna de texto.
- [x] Importar pedidos desde una planilla, en dos pasos: vista previa que dice con qué cliente y
      con qué variedad coincide cada fila, y recién después la creación como borradores.
- [x] Eliminar un pedido definitivamente, con motivo obligatorio y foto en la auditoría. Permiso
      `orders.delete`, que no viene con ningún rol: se concede a mano y quitarlo lo apaga.
      Pedido como posiblemente temporal, para limpiar lo que quedó de las pruebas; si deja de
      hacer falta, alcanza con revocar el permiso antes de sacar el código.

## P0 - Operational capture

- [x] Persisted provider-neutral inbound events with idempotency (`messaging_webhook_events`).
- [x] Conversations and messages linked to customer identities.
- [x] Scoped quick-response template CRUD.
- [ ] One reviewable order draft per order intent.
- [x] Zod-validated AI extraction candidates (`extract_order`, Fase 6).
- [ ] Human review before creating an order.
- [ ] Inline customer lookup/create/edit from capture.
- [ ] Combined customer order and conversation history.

## P0 - Web

- [x] Landing.
- [x] CMS.
- [x] Menu display.
- [x] Guest order wizard.
- [x] Customer portal base (`/mi-cuenta`: acceso por enlace de correo, pedidos, domicilios).

## P0 - WhatsApp

- [ ] Meta setup (esperando credenciales reales — ver MESSAGING_WHATSAPP.md "As built").
- [x] Webhook.
- [x] Multi-account router.
- [x] Inbox.
- [x] Outbound.
- [x] Templates.
- [x] Delivery statuses.
- [x] Customer resolution.
- [ ] Human-approved AI reply suggestions.

La operación no va a pagar la Cloud API, que se cobra por conversación iniciada por el negocio y
es exactamente el caso de avisar a cien clientes por semana. Entonces **avisar es a mano**: lo que
construimos no es el envío sino la cuenta de a quién ya se le avisó.

- [x] Pantalla de **Avisos**: la cola del período, derivada de los pedidos confirmados, con el
      texto ya resuelto por cliente y el enlace `wa.me` que abre el chat escrito.
- [x] `manual_notices`: registra sólo lo que se hizo (mandado o salteado). Una fila sin registro
      es un pendiente, así que no hay cola que mantener ni limpiar entre semanas.
- [x] **Mensajes guardados** en el Panel de control: escribir las plantillas con las variables
      del pedido y verlas resueltas con valores de ejemplo antes de guardar.
- [ ] Las acciones de reparto (`ON_MY_WAY`, `AT_ADDRESS`, `DELIVERED_THANKS`) por el mismo camino
      manual desde la hoja de ruta; hoy siguen apuntando a la Cloud API.
- [ ] Escribir las primeras plantillas reales con la operación.

## P0 - AI

- [x] Provider interface.
- [x] Model capabilities.
- [x] Router/fallback.
- [x] Prompt registry.
- [ ] Usage/budgets (solo habilitado/deshabilitado por ahora, sin costo/cuota real).
- [x] Rewrite.
- [ ] Customer reply.
- [x] Extract order.
- [ ] Extract customer/availability.
- [ ] Menu copy.

## P1 - Production

- [x] Partial snapshot.
- [x] Final snapshot.
- [x] Delta.
- [x] PDF/Excel/message exports.
- [x] Actual production.
- [x] Surplus.
- [x] Opportunity sale.
- [x] Stock para la venta, fase 1 (STOCK_PLAN.md): tabla `production_stock`, carga en Cocina, suma
      en producción y en lo disponible, conversión del cliente STOCK
      (`packages/db/scripts/convert-stock-customer.sql`).
- [x] Stock, fase 2: "Sale del stock" en la carga de pedidos, con lo disponible a la vista; lo
      vendido del stock no suma a lo que se cocina.
- [ ] Stock, fase 3: etiquetas del stock al producirse ("Incluir el stock").

## P1 - Ubicaciones

- [x] Asistente de ubicaciones (ADDRESS_SANITIZER_PLAN.md): pasada automática y revisión uno por
      uno de los domicilios sin ubicación, con avance.
- [ ] Darle al asistente su lugar en el menú (hoy se entra desde el tablero).

## P1 - Interfaz

- [x] **Panel de control en el teléfono** (SETTINGS_MOBILE_NAV_PLAN.md): inicio con tarjetas y buscador, encabezado "‹ Panel de control" con cambio de sección en una hoja; se retiró la pastilla plegada. Además, la barra superior ya no se pasa del ancho entre 681 y 1100 px.

## P1 - Tablero

- [x] Feed, fase 1 (DASHBOARD_FEED_PLAN.md): publicaciones del equipo (aviso, cambio, novedad del
      sistema), fijadas, "lo leí" con quién falta, alertas de repetidos y correos por revisar.
- [x] Feed, fase 2: punto de nuevas, avisos del navegador, respuestas y 👍, agenda y mensajes,
      hecho y mañana por persona.
- [ ] Feed: imagen en una publicación; "sin leer" de WhatsApp de clientes.
- [x] Feed, fase 3: consejos del día (habituales que faltan, sin ubicación, sin barrio, lo más
      pedido, ritmo de ventas para el superadmin).

## P1 - Logistics

- [x] Route CRUD.
- [x] Hoja de ruta por zona (`geographicZoneId` opcional en `POST /routes`).
- [x] Descartar propuestas de ruta sin publicar.
- [x] Páginas públicas de privacidad (`/privacidad`) y condiciones (`/terminos`), aptas para la
      verificación de OAuth de Google.
- [x] El formulario ofrece sólo fechas con pedidos por rutear, con el conteo.
- [ ] Time windows.
- [x] Optimization adapter (`@verdeo/routing` — determinista, sin ventanas horarias; ver
      DELIVERY_AND_ROUTES.md "As built").
- [x] Publish.
- [x] Delivery PWA.
- [x] Message triggers.
- [x] Delivery confirmation.
- [x] **El sitio de reparto (`/reparto/:token`) reemplaza a la app y a las cuentas de repartidor.**
      Se genera un enlace por ruta publicada, vence, y generar uno nuevo da de baja el anterior.
      Lleva el mapa, el horario en que recibe cada cliente, cómo entrar, qué entregar y qué cobrar;
      confirma entrega y cobro en un solo movimiento y lleva a la vista cuánto hay para rendir.
      Desde el panel se ve cómo va la ruta con la misma cuenta. El rol `repartidor`, la app
      `/delivery` y la asignación de paradas a usuarios se eliminaron.
- [x] **La franja horaria del domicilio** (`delivery_window`) se carga desde la ficha del cliente y
      se ve en la hoja de reparto, debajo de la dirección. Texto libre: la realidad de cada cliente
      no entra en un selector de horas, y quien lo lee es una persona manejando.
- [x] **Entrega fallida y avisos al cliente, desde el enlace.** Estaban detrás de permisos que, con
      el rol eliminado, no tiene nadie: la operación había perdido la capacidad de registrar una
      entrega fallida. El motivo sale de la lista cerrada de siempre.
- [ ] El tipo de token `repartidor_access` ya no se emite, pero sigue aceptado para no cortar los
      que están en la calle. Sacarlo del contrato cuando hayan vencido todos.
- [x] **Qué entregar en cada parada** (`deliveryDetail` en `@verdeo/orders`): una vianda estándar se
      nombra por variedad y tamaño —"Menú Keto 400"—, que es lo que dice su etiqueta; un Intuitivo,
      sólo por su tamaño —"Intuitivo 250"—: el detalle de los platos no le sirve al repartidor, la
      vianda ya va rotulada con el cliente. Las unidades se escriben sólo
      cuando son más de una. Lo arma el servidor una vez por ruta, así que la vista, el mensaje de
      WhatsApp, el CSV (columna "Qué entregar") y la app del repartidor dicen exactamente lo mismo.
- [x] Días de reparto por ciudad y alerta de "a despachar hoy" (ver DELIVERY_AND_ROUTES.md).
- [x] **Rutas y repartos** (plan en DELIVERY_RUNS_PLAN.md, las tres fases hechas el 2026-10-14): repartos por ciudad y fecha entre los
      pedidos y las hojas de ruta. Fase 1: modelo, creación automática y lista; fase 2: mover pedidos
      y consolidar; fase 3: rutas desde el reparto. Decisiones abiertas en el plan.

## P1 - Payments

- [x] Pending/paid/to-settle.
- [x] Cash collection.
- [x] Settlement.
- [x] Dashboard.

## P1 - Labels

- [x] Renderizador único de etiquetas, fondo blanco, logo arriba y layouts (LABELS_RENDERER_PLAN.md, fase 1).
- [x] Etiquetas: el nombre del cliente se configura (mostrar, tamaño, arriba/abajo; migración 0065) e imprimir abre la pestaña en el clic para esquivar el bloqueador de ventanas; `ActionButton` ya no se traba en modo estricto.
- [x] Etiquetas por hoja: se suman 15, 18 (3 × 6) y 21 (3 × 7) a las grillas de 3 columnas; faltaba 18 y caía en 5 × 4.
- [x] Visor con vista previa en vivo, zoom y anterior/siguiente (fase 2).
- [ ] Cocina, stock y calibración en el mismo renderizador (fase 3); layouts "tamaño a la vista" y "con banda".

- [x] Label templates (`LabelSettingsPage` + `labels-export.ts`; impresión bajo demanda desde
      producción, nunca automática al confirmar un pedido).
- [ ] Multi-copy.
- [x] Order ID.
- [ ] QR token.

## P1 - Content/AI

- [ ] Story 1080x1920.
- [ ] Brand templates.
- [ ] Image generation provider.
- [x] AI Workbench.

## P2 - Customer surveys

- [x] Survey editor/engine (`SurveysPage`, preguntas configurables).
- [x] Token público por encuesta + ruta `public/survey/:token` (`PublicSurveyPage`).
- [x] QR de distribución de la encuesta (se genera en la pantalla, junto al enlace público). En
      Labels sigue faltando.
- [x] Pantalla de resultados/estadísticas por encuesta (`SurveyResultsPage`, gateada por permiso).
- [x] **Decidido: los dos modelos conviven.** El envío 1:1 sigue igual —un token por cliente, de un
      solo uso, y sabe quién respondió— y se le suma un enlace público por encuesta: uno solo,
      compartible, anónimo, que no se consume. Responden preguntas distintas: "¿cómo estuvo tu
      pedido?" se le manda a una persona, "¿qué menú querés la semana que viene?" se tira en un
      grupo. El segundo envío desde el mismo navegador se frena con `localStorage`, que evita el
      doble envío por error y no pretende ser a prueba de quien se proponga votar de más — impedir
      eso exige identificar, que es lo que un enlace anónimo viene a evitar.
- [x] Eliminar encuestas, con sus preguntas y sus respuestas.

## P2

- [ ] Instagram adapter.
- [ ] Messenger adapter.
- [ ] Email adapter.
- [x] Internal messaging (chat de staff con presencia y no-leídos).
- [ ] Marketing automation.
- [x] Advanced analytics (Estadísticas: por zona, semana, tamaño, variedad y día).
- [ ] Recommendation learning.

## Respaldos y restauración

- [x] **Descarga del respaldo en JSON** (`/app/respaldos`, permiso `backups.manage`, que no viene
      con ningún rol). Diez grupos elegibles, recorte por ciudad y por período, y un manifiesto con
      la fecha, la versión de la aplicación, cuántas migraciones tiene la base y cuántas filas trae
      cada tabla. Las ciudades y las zonas viajan siempre que se lleve algo que las referencia.
- [x] **Lo que nunca sale**: contraseñas, sesiones, tokens y credenciales. Tampoco usuarios y roles
      (decisión explícita), ni la auditoría, ni las estadísticas —se recalculan de los pedidos, y un
      número guardado que ya no coincide con sus datos es peor que no tenerlo.
- [x] **Restauración** con cuatro frenos: cargar el archivo, elegir modo, **simular** (un modo del
      servicio que lee y no escribe) y escribir la palabra. Dos modos —sólo lo que falta y
      reemplazar—, transacción única, y rechazo de un archivo de otro esquema. **Nunca borra**: una
      fila que está en la base y no en el archivo se queda. Seis tests en `backup.test.ts` fijan
      todo eso.
- [x] **La restauración queda en auditoría** (`backups.restored`), en la misma transacción que la
      escritura: si el registro falla, la restauración no queda hecha sin rastro. Guarda quién,
      en qué modo, cuántas filas por tabla y de qué archivo (fecha, versión de la aplicación y del
      esquema). Una simulación no se registra: no escribió nada.
- [x] **Auditoría de visibilidad por rol.** Tres roles reales (superadmin, operador, repartidor),
      tres usuarios y ninguna excepción en uso. Resultados: el rol `cocina` se eliminó —cocina recibe
      información, no entra al panel—, y cinco endpoints tomaban la ciudad del parámetro sin
      cruzarla con las de la sesión (estadísticas, rutas, cobros, calendario y respaldos): cerrado
      con `resolveSiteQuery`, con tests que lo fijan.
- [x] **El rol operador ya puede trabajar la semana.** No tenía ningún permiso de `orders.*` ni de
      `customers.*`: armó rutas y registró cobros desde el primer día, pero no podía tomar un pedido.
      Lo que le toca a cada rol pasó a ser data en un solo lugar (`role-defaults.ts`) —estaba
      repartido en cuatro bloques de `seed.ts`, que carga datos de demostración y por eso nunca se
      volvió a correr contra producción— y lo aplica `pnpm db:seed-permissions`, que sí se puede
      correr contra una base en uso. Concede y nunca quita: un permiso dado a mano desde la pantalla
      de roles es una decisión de la operación. Cuatro tests lo fijan.
      **Corrido contra producción el 1 de octubre de 2026**: 18 concesiones nuevas al operador.

## Deuda encontrada, sin resolver

- [x] **`updateMenu` borraba y recreaba todas las ofertas de la semana**, dejando sin vínculo a los
      pedidos ya cargados (231 al encontrarlo). Ahora hace upsert contra los índices únicos
      (menú, tamaño) y (menú, variante), así que una variedad que sigue en el menú conserva su `id`;
      se borra sólo lo que el operador sacó. Cubierto en `menu-update.test.ts`.
- [x] **El ciclo de venta es uno solo para todas las localidades y `updateMenu` lo reescribía desde
      cualquier revisión regional**, así que guardar la semana de una ciudad le cambiaba el nombre y
      las fechas a las demás. Desde una revisión regional el ciclo ya no se toca y se rechaza con un
      mensaje si vienen valores distintos; el formulario los muestra de sólo lectura.
- [x] `audit` y `observability` ya tienen tests (5 y 10). Los dos que importan: que `AuditService`
      no se trague un fallo del sink —corre dentro de la transacción de quien audita, y tragarlo
      daría la operación por buena sin dejar rastro— y que el logger tape tokens, claves y headers
      de autorización. Para poder comprobar lo segundo, `createLogger` acepta un destino opcional:
      por defecto pino escribe al descriptor 1 y lo que sale no se puede leer desde un test.
- [x] **La fecha de entrega salía corrida un día** en todo ciclo que cierra después de las 21:00
      (el de septiembre cierra el domingo 13 a las 23:15, que en UTC ya es lunes 14). Se tomaba la
      fecha UTC del cierre. Ahora la decide el servidor a partir del cierre del ciclo, en hora de
      la operación (`deliveryDateFor` en `@verdeo/orders`), e ignora la que manda el navegador; los
      scripts de datos de prueba usan la misma función. Las pantallas que calculaban "hoy" en UTC
      —tablero del teléfono, agenda del tablero, calendario— usan `todayInOperation()` y ya no se
      adelantan un día de noche.

- [x] **El keep-alive de Supabase no mantenía vivo nada.** Pegaba a `/auth/v1/settings`, que
      contesta la configuración de Auth sin tocar Postgres: el cron corría todos los días, el log
      decía que Supabase respondía, y el proyecto se pausó igual —dos veces—. Un proyecto pausado
      rompe el build del frontend, así que producción queda congelada en el último commit que
      llegó a construirse y lo que se ve son síntomas sueltos que parecen bugs. Ahora hace un
      `upsert` por PostgREST contra una tabla `keep_alive`, que es llegar a la base de verdad, y
      se informa aparte del ping. Requiere crear esa tabla una vez: el SQL está en
      `VERCEL_DEPLOYMENT.md`.

## Asistente de la landing

- [x] Widget abajo a la derecha, con opciones configurables desde Ajustes.
- [x] Respuestas híbridas: texto escrito más datos en vivo (menú, precios, zonas, medios de pago).
- [x] Pregunta la ciudad cuando la respuesta depende de ella, y la recuerda por la visita.
- [x] "Hablar por WhatsApp" como salida cuando ninguna opción alcanza.
- [x] Conversación en `sessionStorage`: sobrevive a un F5, no reaparece una semana después.
- [x] Contador anónimo por opción, para saber qué se pregunta sin guardar conversaciones.
- [ ] Sub-opciones (`preguntar`): el contrato y el widget ya las soportan, la pantalla de
      configuración todavía no las deja editar. Es lo primero que agregaría si hace falta un
      segundo nivel.
- [ ] El widget sólo está en la landing. En `/pedido` competiría con el formulario, que es adonde
      el asistente manda; extenderlo a otras páginas es mover una línea.

## Interfaz: lo que queda del análisis

Del relevamiento del 9 de septiembre de 2026 (19 hallazgos). Hechos: fechas unificadas, estados de
cliente traducidos, teléfonos formateados en la ficha, tono de fila por estado, hover de fila, la
semana en la ficha del pedido, y el vacío de "Ver pedidos" con botón para limpiar filtros.

- [x] **Los errores dicen qué hacer** (`lib/errors.ts`): separa sin permiso, sin conexión, sesión
      vencida, rechazo por una regla y fallo del servidor, y cada uno trae su salida. `errorMessage`
      pasa por ahí, así que las cuarenta pantallas que muestran una línea mejoraron sin tocarlas;
      "Ver pedidos" usa además `ErrorNotice`, con el botón de reintentar sólo donde sirve.
- [x] **Un solo patrón de confirmación** (`ConfirmDialog`): marcar listo un lote, publicar una
      ruta, descartar una propuesta y eliminar un cliente. El texto dice qué va a pasar y a cuántas
      cosas. Queda afuera el diálogo de cancelar un pedido, que además del sí/no pide un motivo de
      una lista: no es la misma pregunta.
- [x] **`<ActionButton>`** en los botones que guardan o publican: exportar, etiquetas, guardar
      borrador y publicar en Contenidos, zonas, ayuda, formato de etiqueta, publicar menús y
      revisiones, encuestas, roles y excepciones. Deshabilitar mientras corre es además la única
      defensa contra el doble clic en rutas que no son idempotentes.
- [x] **El éxito se avisa por una sola vía**: 22 confirmaciones que usaban el renglón de los errores
      pasaron al aviso flotante, que es la regla que el código ya tenía escrita. El renglón quedó
      para lo que hay que resolver, con aspecto de aviso (`.screen-notice`) y no de confirmación:
      compartir recuadro entrenaba a ignorarlo, y ahí después aparece un error de verdad.
- [x] **`<EmptyState>`** con título, explicación y acción. La tabla acepta un vacío con contenido y
      no sólo una frase. Puesto donde el vacío suele ser un filtro de más —Pedidos, con el botón que
      lo limpia— y donde es real —Rutas y Encuestas, con la acción que lo llena. Quedan vacíos
      sueltos en Contenidos, Usuarios y Mi cuenta.
- [x] **Totales al pie** de la tabla de pedidos: cuántos, cuántas unidades, cuánta plata y cuántos
      cobrados, sobre lo filtrado y no sobre el histórico. Una columna declara su propio total, así
      que las que no suman nada dejan la celda vacía en vez de mostrar ruido.
- [x] **Nombres de menú normalizados al guardar** (`normalizeMenuName`), y los cuatro que ya
      estaban gritados corregidos en producción. La regla sólo interviene si el texto está
      enteramente en mayúsculas: "Menú KETO" escrito así a propósito se conserva. Los snapshots de
      los pedidos vendidos no se tocan — eso decía la etiqueta ese día.
- [x] **Cambiar de ciudad sin recargar la aplicación entera.** El selector guarda y avisa; la
      pantalla en curso se vuelve a montar (un `key` en el árbol de rutas) y pide sus datos con la
      ciudad nueva. Se sigue perdiendo lo que había en pantalla, que es deliberado —un formulario a
      medio llenar con un cliente de Neuquén no se guarda como pedido de Mendoza—, pero ya no se
      vuelve a bajar la aplicación ni a revalidar la sesión.
- [ ] Agrupar la navegación por momento del ciclo semanal y no por módulo.
- [x] **Barra fija con guardar y total** en los dos formularios de pedido, en pantallas angostas.
      En el panel se apoya arriba de la barra de accesos del turno para no taparla.
- [x] **Cargar atenúa lo que hay en vez de vaciarlo** (`.is-refreshing`): auditoría, cocina y
      etiquetas conservan la lista mientras llegan los datos del filtro nuevo.
- [x] **Los vacíos no se anuncian**: la ficha de un domicilio ya no escribe "Sin datos territoriales
      adicionales"; lo que sí importa —sin geocodificar— lo dice el estado de arriba.
- [ ] Búsqueda global con `Ctrl+K`. No urgente: vale cuando el equipo pase de tres personas.
- [x] **Imágenes de marca livianas** (`lib/images.ts`): logos de menú, ícono, logo del hero y
      lechuza en WebP al doble del tamaño en que se muestran. La PWA ya no precarga los originales
      (precache de más de 5 MB a 1,3 MB).
- [x] **Aviso de versión nueva** (`UpdatePrompt`, `registerType: 'prompt'`): después de un deploy
      aparece "Hay una versión nueva" con Actualizar / Después, y se busca versión cada 30 minutos.
- [ ] `EmptyState` y `ActionButton` en el resto de las pantallas (ver arriba).
- [ ] Ícono _maskable_ para Android (ver PWA en `MVP_DASHBOARD_ACCESS.md`).

## Ayuda del panel (la lechuza de los operadores)

- [ ] **Ayuda al día** (HELP_AND_HINTS_PLAN.md): test de cobertura, revisar los 36 artículos, escribir stock, tablero, Panel de control, ubicaciones, reparto e importar; fecha de revisión. Regla: el cambio de una pantalla toca su artículo en el mismo commit.
- [ ] **Ayudas al pasar el mouse** en escritorio (2 s): mecanismo con `data-hint` y catálogo, interruptor en Apariencia, primeras 15–20 ayudas.

- [x] La lechuza abajo a la derecha en todo el panel; es el único acceso a la ayuda (el menú
      lateral ya no tiene "Ayuda"). El editor de artículos sigue en `/app/ayuda`.
- [x] Ramas por categoría con `/`, búsqueda sin tildes, enlaces entre artículos y a pantallas.
- [x] Colores del tema elegido en Apariencia, claro y oscuro.
- [x] 31 artículos, gateados por permiso.
- [ ] Revisar con alguien de la operación dos artículos escritos sin confirmación en el código:
      "Pedidos que llegan por la web" (que entran pendientes de confirmar) y "Usuarios, roles y
      permisos" (dónde están las excepciones).
- [ ] Respuestas con datos en vivo: "¿qué me falta para cerrar la semana?" (borradores sin
      confirmar, domicilios sin geocodificar, pedidos sin ruta), "¿qué falta cobrar?", "¿cómo va la
      semana?". Cada una respeta la ciudad elegida y los permisos.

## Ciudades y zonas

La landing anuncia más cobertura de la que el sistema tiene cargada.

- [ ] **Córdoba**: crearla (prefijo sugerido `CBA`, zona Centro, WhatsApp 351 300 7925), distribuirle
      el menú y cargar sus precios. Queda a cargo de la operación.
- [ ] **Río Negro** está activa pero sin menús: no puede vender. Además "Cipolleti" está mal
      escrito y faltan Fernández Oro y Villa Regina.
- [ ] **Buenos Aires** tiene una sola zona ("Zona General"); la landing nombra 5 barrios de CABA y 6
      localidades de Zona Norte.
- [ ] **Mendoza**: faltan Godoy Cruz, Guaymallén y Luján de Cuyo; decidir si San Rafael sigue.
- [ ] WhatsApp público de cada ciudad (hoy vacío en todas) y punto de partida del reparto (hoy
      ninguna lo tiene: el optimizador arranca desde la primera parada).
- [ ] Bahía Blanca: postergada.

## Entrega final

Ver `docs/12-development/ENTREGA_FINAL.md`: qué bloquea abrir (usuarios de producción, permisos del
operador en la base, limpieza de datos de prueba, ciudades y zonas, externos) y qué queda afuera a
propósito.

- [x] **`--site` en `auth:provision-user`**: sin ciudad asignada, quien no sea superadmin entra al
      panel y no ve nada, porque el alcance sale de `user_operating_sites` y el script no escribía
      ninguna fila ahí. El camino recomendado sigue siendo la invitación desde Usuarios, que ya ata
      rol y ciudad y deja que la persona elija su clave.

## Ventanas horarias

- [x] La ventana del cliente viaja con la parada a los cuatro lugares: pantalla de Rutas, mensaje de
      WhatsApp, planilla y minisitio del repartidor. Antes se cargaba en la ficha y se veía sólo en
      el minisitio — justo donde ya no sirve para decidir el orden.
- [ ] Que el optimizador las respete. Requiere que la ventana deje de ser texto libre y pase a dos
      horas (desde/hasta) en campos separados, más la migración de lo ya cargado. Un parser sobre el
      texto actual falla en silencio y manda la parada a cualquier lado, que es peor que no ordenar.

## Carrito

- [x] Varias variedades en un pedido desde el formulario. El backend ya las aceptaba; lo que mandaba
      una sola era la pantalla. Lo elegido y no agregado entra solo al guardar, así que el pedido de
      una variedad no paga el costo de la función.
- [x] La misma variedad repetida en dos renglones, que es un pedido válido y no un duplicado.
- [ ] El pedido web (`/pedido`) sigue siendo de una variedad: usa su propio formulario.

## Intuitivo de más platos

- [x] La cantidad del tamaño pasa de ser una igualdad a ser un piso: más platos es un pedido válido,
      menos se rechaza. El techo lo fija cada ciudad; quince por defecto.
- [x] Repetir un plato. Ya estaba en la especificación y la base siempre lo aguantó: lo impedía el
      selector, que usaba un tilde donde hacía falta una cuenta.
- [x] Precio propuesto por regla configurable por ciudad: proporcional, por coeficiente o monto fijo
      por plato extra, con redondeo al escalón elegido. El precio del tamaño nunca se toca.
- [x] La regla se configura en Panel de control → Menú personalizado, sin deploy.
- [ ] El menú sigue admitiendo hasta cinco platos base por variedad
      (`weekly_menu_items_slot_check`). Es la definición del menú y no el tope del pedido, pero si
      alguna vez se quiere un tamaño de ocho platos estándar, hay que subirlo.

## Auditoría: que diga qué se hizo

Pedido del product owner, anotado para después.

**Lo que ya existe.** El registro guarda quién (`actor_type`, `actor_user_id`), qué (`action`), sobre qué
(`entity_type`, `entity_id`), el antes y el después (`before`, `after`) y datos sueltos (`metadata`),
más `request_id` y `correlation_id`. Hay más de setenta acciones distintas, y ya incluyen
`order.created`, `order.updated`, `order.status_changed` y `order.deleted`. El conteo es de piso: las
que se pasan por funciones auxiliares (`auditCustomerMutation`) no aparecen en una búsqueda simple.

**Lo que probablemente falta es la lectura, no la escritura.** Hay que confirmarlo mirando la pantalla
con datos reales antes de prometer nada.

- [ ] **El hueco enorme de la pantalla.** Entre el título y los filtros queda un espacio en blanco de
      casi una pantalla, y el primer evento aparece recién abajo. Es un bug de maquetación.
- [ ] **Una frase por evento.** Hoy se ve `auth.login_succeeded`. Tendría que decir "Santiago entró al
      panel" o "Isabella confirmó el pedido NQN-00123": el código de la acción es para quien programa.
- [ ] **El antes y el después, legibles.** Mostrar qué cambió campo por campo ("total: $25.000 →
      $30.000") en lugar del JSON crudo.
- [ ] **Seguimiento de un pedido.** Desde un pedido, ver todo lo que le pasó —creado, editado,
      confirmado, cobrado, avisado, eliminado— en una línea de tiempo. El filtro por ID de entidad ya
      lo permite; falta llegar a él desde la ficha.
- [ ] **Una pasada de huecos.** Recorrer cada mutación del sistema contra las acciones auditadas.
      Candidatas conocidas: alta y baja de fondos de etiqueta, el vaciado de datos de prueba (un
      resumen de lo borrado) y la importación de pedidos (un evento por importación con cuántos
      entraron y cuántos fallaron, además de los de cada pedido).
- [ ] Decidir si el registro tiene retención o crece para siempre.

## Pedidos que llegan por email

- [x] Pegar los emails del formulario del sitio en el diálogo de importación: se lee celular,
      dirección, barrio, cantidades y mensaje; se reconoce al cliente por celular argentino o email;
      se empareja cada variedad con el menú; y se avisa si el cliente ya tiene un pedido igual.
- [x] Los formularios todo en cero se separan como consultas, con enlace a WhatsApp, y no se importan.
- [x] Corregido: los pedidos importados de una planilla tenían un origen que la API no sabía leer, y
      hacían fallar con un 500 la pantalla de Pedidos entera.
- [x] Corregido: los nombres parecidos no encontraban a la misma persona con y sin segundo nombre.
- [x] **Recibir los emails sin pegarlos.** Análisis en `docs/12-development/INBOUND_LISTENERS_PLAN.md`:
      sin servidor, con un Google Apps Script en la cuenta que manda los mails a un endpoint firmado,
      y una bandeja de "Pedidos entrantes" para revisarlos.
- [ ] Crear el domicilio del cliente a partir de la dirección y el barrio del email, con su zona.
      Hoy el pedido lleva la dirección como texto y la zona se asigna desde el CRM.
- [ ] Mapear la ciudad del asunto ("Capital Federal") a una ciudad del sistema, para avisar cuando
      un pedido llega con una ciudad distinta de la que está elegida arriba. Hoy sólo se muestra.

## Sanitizador de direcciones

Plan completo en `docs/03-features/ADDRESS_SANITIZER_PLAN.md`.

- [x] Fase 1: control previo en rutas con la lista de pedidos del día sin ubicación y botón para
      ubicarlos. Antes quedaban afuera de la ruta sin avisar.
- [x] Fase 2: normalizador con IA (texto estructurado, nunca coordenadas) + geocodificador, con
      botón "Ubicar" en el detalle del pedido y creación del domicilio a partir del pedido.
- [x] Fase 3: ubicar en lote (ya desde la fase 1) y ajustes por ciudad: IA sí/no, aceptar sola,
      umbral, radio y referencia de la ciudad. El orden de procedimientos no es reordenable (hay un
      solo geocodificador).
- [x] Fase 4: ubicar al importar pedidos; métricas de acierto y de uso de la IA.
- [ ] Un segundo geocodificador (OpenStreetMap u otro) para que el orden de procedimientos sea
      configurable de verdad; medirlo antes con direcciones reales.

## Carga de datos

Plan completo en `docs/08-delivery/PLAN_CARGA_DE_DATOS.md`.

- [x] Fase 1: repetir el pedido anterior del cliente, pegar el mensaje de WhatsApp, elegir cliente
      con teclado y buscarlo por teléfono escrito como sea, guardar y confirmar en un paso.
- [ ] Revisar teléfonos ya guardados con la clave vieja: los que se cargaron en formato local con
      el 15 pueden haber quedado con un número equivocado.
- [ ] Fase 2: aviso de cliente duplicado al crearlo, ubicar la dirección al guardar, validación en
      el campo, precios precargados y autocompletar platos en el menú semanal.
- [ ] Fase 3: importación sin pegar, corrección en la vista previa, domicilio con zona desde el email.

## Etiquetas de cocina

Detalle en `docs/03-features/LABELS_AND_QR.md`.

- [x] Una por plato sin cliente, platos intercalados, 24 por hoja (3 × 8), diseño de la hoja de
      producción, abreviatura por variedad, fecha de elaboración, tamaño opcional, Intuitivo con
      nombre opcional.
- [ ] Calibrar márgenes y separación con la matriz de Illustrator de la hoja actual.
- [ ] Cargar las abreviaturas del período actual (editar el menú publicado).

## Pedidos: día de reparto y franja horaria (2026-10-19)

- [x] Dos campos de texto libre en el pedido, pedidos por los operadores: "Día de reparto" y "Franja horaria". Se cargan en la toma de pedidos, se editan en la ficha (también con el pedido listo) y se ven en la ficha y en la vista rápida. No reemplazan la fecha de entrega ni la ventana del domicilio. Migración 0066.

## Pedidos en el teléfono (2026-10-19)

- [x] Tarjeta compacta: el menú "⋯" va arriba, al lado del estado, con el paso que sigue primero; se sacó la fila de botones del pie.
- [x] "Marcar listo" deja de ser botón (en teléfono y escritorio): va al "⋯". Para todos juntos sigue "Marcar listos por zona".
- [x] Vista "Tarjetas / Columnas" en el teléfono (`DataTable` con `narrowViewKey`): la tabla de escritorio compacta, con scroll de costado, cliente fijo, orden por encabezado y el mismo selector de columnas. Se recuerda por navegador. Desde 2026-10-30 el selector son dos íconos (cuadritos / grilla) en una cápsula, con el elegido resaltado.

## Domicilio en dos líneas (2026-10-19)

- [x] Línea 1 (calle, número, ciudad: lo único que se geocodifica) y línea 2 (piso, depto, timbre, barrio, detalles). En el pedido: `orders.delivery_address_line2` (migración 0067). En el domicilio del cliente se reusa `customer_addresses.unit`, que pasa de "Unidad / piso" (80) a la línea 2 entera (300).
- [x] Toma de pedidos, ficha, vista rápida, columna Domicilio, alta de cliente y de domicilio, formulario del sitio, Mi cuenta, hoja de reparto y Rutas muestran o piden la línea 2. Al elegir un domicilio, la línea 2 viene de él salvo que se escriba otra.
- [x] Probado: el buscador recibe sólo la línea 1.
- [ ] Separar las direcciones viejas que tienen todo mezclado en la línea 1 (con el normalizador de IA, que ya distingue la unidad, como sugerencia que confirma una persona).
- [ ] Importación de pedidos por email: mandar el barrio y el piso del formulario a la línea 2.

## Cocina más simple (2026-10-19)

- [x] Planilla de cocina con el formato del cliente: hoja "Pedido", primera al descargar. Un renglón por menú y tamaño en mayúsculas (sin "Menú"), un renglón en blanco entre menús, los Intuitivos como un menú más, cinco columnas (plato 1 = lunes … plato 5 = viernes) con las porciones, y el total de porciones (fórmula) abajo a la derecha. Suma pedidos y stock.
- [x] Snapshots: se guarda el consolidado cada vez que se exporta (planilla, imprimir, WhatsApp), si la persona tiene `production.generate`. Se fue la sección "Snapshots" y los botones de parcial y final.
- [x] El consolidado se calcula solo al elegir período o reparto (se fue "Generar salida").
- [x] Cabecera en dos renglones: período y reparto; después Descargar planilla (principal), Imprimir, Copiar para WhatsApp, Etiquetas y, separado, Cerrar período. En el teléfono, de a dos.
- [x] "Stock para el cierre" con − y + por menú (sin Intuitivos), guardado en cada toque. Se fueron "Informar producción real" y la tabla de excedente de la pantalla (el backend sigue).
- [x] Estilos de la hoja "Pedido" (encabezado gris con letra blanca, última columna del encabezado en negro, menús sobre gris claro, bordes finos): la planilla de producción se escribe con `xlsx-js-style` 1.2.0 (el mismo SheetJS con estilos), importado por defecto porque es CommonJS.
- [ ] Porciones distintas por plato (cuando alguien pide sin un plato): hoy las cinco columnas salen iguales.

## Platos con menú de origen y "Por cobrar" (DISH_IDENTITY_AND_DEBTORS_PLAN.md, 2026-10-20)

- [x] Fase 1: origen del plato en el Intuitivo (`source_menu_item_id`, `source_family_snapshot`), pedidos viejos completados sólo si no hay ambigüedad, servidor que acepta ids, selector agrupado por menú, origen visible en la ficha y en cocina.
- [x] Fase 2: hoja "Pedido" con el Intuitivo desarmado en los renglones de sus menús, y "Platos a preparar" por plato y menú.
- [ ] Fase 3: etiquetas con el origen (el formulario del sitio ya elige con menú; el importador y la IA mandan nombres y se ubican si no hay ambigüedad).
- [x] Fase 4: sección "Por cobrar" (vista sobre pedidos de períodos cerrados sin cobrar), detalle por cliente, cobrar desde ahí, aviso por WhatsApp, línea en la ficha del cliente y alerta del tablero.

## La dirección del pedido queda en la ficha del cliente (2026-10-20)

- [x] Corregido: la dirección escrita al cargar un pedido quedaba sólo en el pedido, y el cliente sin domicilio en su ficha (visto en Córdoba, que no tenía zonas). Ahora, al guardar el pedido, si el cliente ya tiene esa dirección se usa y, si no, se crea su domicilio con la zona elegida en el formulario (selector "Zona del domicilio", sólo si la ciudad tiene más de una) o con la única de la ciudad. El primero del cliente es su principal. El pedido va a la dirección escrita y no a la principal. Sin zona posible, se guarda como antes. La zona tiene que ser de la ciudad del pedido.
- [x] Para los pedidos viejos: `packages/db/scripts/addresses-from-orders.sql` (editor de Neon, vista previa y bloque BEGIN … COMMIT). Toma las ciudades con exactamente una zona activa.
- [x] Mover clientes y pedidos entre ciudades (hecho el 2026-10-21: `POST /api/v1/orders/:id/site` y `POST /api/v1/customers/:id/site`, con `preview` para ver qué cambia sin guardar; botones "Mover a otra ciudad" en la ficha del pedido y "Cambiar de ciudad" en la del cliente; si la ciudad destino no ofrece una variedad del pedido, no lo mueve y dice cuál. Decisiones del 2026-10-20: lo pueden hacer los operadores; mover un cliente mueve al instante sus pedidos en borrador, confirmados y listos; número de pedido nuevo con el prefijo de la ciudad; precio y día de reparto se concilian solos; variedades sólo si hace falta; los datos no se corrigen solos; el cliente reemplaza su ciudad).
- [ ] "Por cobrar": alerta en el tablero ("12 clientes con pagos pendientes, $ 480.000").
- [x] Atajo `pnpm db:seed-help` en la raíz (existía sólo dentro de `packages/db`).

## Chat interno (2026-10-21)

- [x] Corregido: tocar una conversación en el panel de Mensajes no hacía nada. El fondo invisible que cerraba el panel al tocar afuera se montaba por encima del panel y se quedaba con el clic. Ahora el panel se cierra escuchando el toque fuera de él (y con Escape), sin una capa encima.
- [x] Quien ya tiene conversación directa no se repite en Contactos (panel y pantalla completa).
- [x] Cada conversación muestra la foto de perfil en círculo, con su estado.
- [x] El cliente STOCK no genera deuda ("Por cobrar" ni la ficha) ni cuenta en Estadísticas (2026-10-21). Mismo criterio que el script de conversión: un cliente llamado "STOCK".

## Arreglos del 2026-10-22 (FIXES_2026_10_22_PLAN.md)

- [x] D: hoja "Conciliado" con el formato del cliente (menús en el orden del menú, 400 antes que 250, stock sumado, Intuitivos por nombre y tamaño, TOTAL).
- [x] B: elegir la fecha de entrega al crear un pedido en la computadora ("Otra fecha" o calendario).
- [x] C: "NUEVO" en el cliente (calculado: a lo sumo un pedido no cancelado; `customers.is_new_override` para forzarlo a mano, migración 0069), interruptor "Cliente nuevo" en la ficha y columna "¿Es nuevo?" en Pedidos.
- [x] A: sobrante del período anterior a la venta en el período nuevo (`production_stock.origin` = `carry_over`, migración 0070). Se pasa al cerrar o se carga a mano en Cocina; se vende y no se cocina.
- [x] Ruta diaria: total en efectivo y transferencia, y transferencias cobradas y no cobradas (en Rutas y en la hoja de quien reparte). El efectivo sale del catálogo de medios de pago (`is_cash`); cobrada = tilde de Cobrado o pago registrado.
- [x] Informe del período (Cocina → "Informe del período", Excel): Resumen (pedidos, total vendido, cobrado, pendiente, efectivo y transferencia, cancelados, clientes que deben), Por medio de pago (con cobrado y pendiente), Por cobrar (cada pedido impago con cliente y contacto) y Stock (de la semana, sobrante recibido, vendido, pasó al siguiente, baja). Sin el cliente STOCK. `GET /api/v1/production/:cycleId/report` (`production.read` + `payments.read`).

## Zonas (2026-10-22)

- [x] Eliminar una zona desactivada: sus domicilios, pedidos, zona preferida de clientes y barrios pasan a una zona activa de la misma operación (`DELETE /api/v1/zones/:id` con `moveToZoneId`, `zones.manage`). Para unificar zonas.
- [x] Corregido: la lista de operaciones decía "0 zonas" en todas (la subconsulta comparaba contra la columna de la zona y no de la operación).

## Etiquetas 2.0 (LABELS_2_PLAN.md, 2026-10-22)

- [x] Motor nuevo en `@verdeo/labels` (`production.ts`): papel Husares H34124 fijo, etiqueta de plato (horizontal) y de menú (vertical) copiadas del PDF de producción, con sus logos.
- [x] La tanda: grupos de platos (por variedad) y de menús (por variedad y tamaño; Intuitivos por cliente), sueltas con cantidad, mezcla de las dos series y "Empezar en la posición".
- [x] Lo impreso queda anotado (`label_prints`, migración 0071); si la tanda repite etiquetas, se avisa y se elige imprimir sólo las nuevas o todas.
- [x] El generador anterior queda archivado en `/app/etiquetas/clasico`.
- [x] Correcciones tras la primera prueba: sin el "*" del principio ni el "(k)"/"(v)" del final, acompañamiento con mayúscula, "ANTIAGE" (no "AGE"), letra regular, ícono y pie fijos y texto centrado como en producción, y el plato a 11,7 / 10,75 / 9,8 pt según entre.

## Jerarquía de orden de los productos (PRODUCT_ORDER.md, 2026-10-22)

- [x] Norma central: Keto 400, Keto 250, Antiage, Real, Vegetariano, Intuitivos (tamaño mayor primero). Una sola implementación en `@verdeo/orders` (`product-order.ts`), aplicada a menús, cocina, stock, sobrante, planillas, Excel de pedidos y etiquetas.

## Etiquetas 2.0 — 2026-10-23

- [x] Las verticales se corrían al imprimir (texto girado fuera de su etiqueta): rehechas con `writing-mode`.
- [x] − / + en cada grupo de la tanda.

## Informe de pedidos del período (ORDERS_PERIOD_REPORT_PLAN.md)

- [x] Informe "Pedidos" + "Reparto" en Excel: un renglón por vianda, por día y en el orden de la ruta, con tiempo estimado de ruta, colores por norma (nuevo, cobrado, franja), totales por día y resumen en la jerarquía de productos. Botón "Informe del período" en Pedidos.

## Novedades en el feed y revisión de UI (2026-10-23)

- [x] Novedades del sistema preparadas para el feed (`packages/db/src/release-notes.ts`) y `pnpm db:seed-release-notes` para publicarlas (no repite las ya publicadas). El feed firma "Verdeo" las novedades sin autor.
- [x] Revisión de UI en local (40 pantallas, escritorio y teléfono): sin errores de consola ni desbordes de página. Corregido: la barra de filtros de Pedidos encimaba botones en escritorio (la grilla aplastaba la columna izquierda; ahora es una fila que se parte). Corregido: el resumen de variedades de cada reparto (Rutas) iba por cantidad; ahora en la jerarquía de productos.

## Planilla de pedidos y stock por lotes (2026-10-23)

- [x] Informe del período, con la planilla real: Intuitivo en negrita cursiva con el menú de cada plato en su día, nuevos rosado (mail) / oscuro (WhatsApp), venta coloreada sólo en transferencias, columna "Pago".
- [x] Stock por lotes (STOCK_LOTS_PLAN.md): lo que sobra al cerrar pasa solo a lotes por período y ciudad (vencen al mes), se vende desde Nuevo pedido con el nombre del período, no se cocina ni se etiqueta, y se corrige en Cocina. Migración 0073.

## El número de pedido es un control interno (2026-10-23)

- [x] El identificador público ("CBA-00004") deja de salir en las salidas: planillas de cocina (pantalla, Excel, WhatsApp, impresión), etiquetas (también la versión anterior), hoja del repartidor, rutas (pantalla y CSV), Excel y CSV de pedidos, informe del período, informe de cierre, avisos y mensajes que se copian a clientes. En las pantallas internas se reemplaza por el nombre del cliente o la fecha. Sigue en la base, en la búsqueda y en la auditoría (el log).
- [ ] A confirmar: lo que ve el cliente (la confirmación de la web, el seguimiento, que funciona con el número, y la variable {{ pedido.numero }} de los mensajes).
- [x] Confirmación al cambiar el cobro (pendiente → cobrado y al revés), en Pedidos y en Por cobrar, con el cliente y el monto.

## Etiquetas 2.0 — 2026-10-24

- [x] Sin etiqueta vertical "Intuitivo"; cada plato de un Intuitivo con el menú del que viene en el pie, y un grupo por pedido.
- [x] La tanda arranca sin nada tildado.
- [x] "×" en la vista previa para sacar una etiqueta de la tanda.

## Repartos y chat (2026-10-24)

- [x] En Nuevo pedido, "Día de reparto" pasa a llamarse "Zona" (se usa para anotar la zona que guía el armado; el dato es el mismo).
- [x] Corregido (2026-11-07, reportado en Córdoba y Buenos Aires): la "Zona" escrita a mano (`deliveryDayText`) se guardaba en el pedido pero no volvía al cargar el siguiente del mismo cliente, a diferencia del domicilio. Ahora, al elegir el cliente, se completa con la del pedido no cancelado más reciente que la tenga (entre los últimos 5), con el aviso "La del último pedido". No pisa lo escrito; si se cambia de cliente sin tocarla, se reemplaza. "Repetir lo de la última vez" copia también zona y franja. Sin migración: sale de los pedidos.
- [x] Corregido (2026-11-07): la columna Zona de la hoja "Reparto" del Informe del período y de "Exportar Excel" (y su hoja "Por zona") salía vacía: leían la zona del domicilio (`operationalZone`, casi nunca cargada). Ahora usan la "Zona" del pedido con la del domicilio de respaldo (`zoneOfOrder`, la misma regla que `zoneOf` en la columna de Pedidos).
- [x] La franja horaria del pedido aparece en cada parada de la ruta y en la hoja del repartidor (si el pedido no tiene, la del domicilio).
- [x] Chat: sin conversaciones con uno mismo; las que se quedan sin otros participantes se pueden archivar.
- [x] Salida y llegada de las rutas: por defecto por ciudad (Ajustes → Reparto) y cambiables en cada ruta, con hora de salida; tiempos estimados por parada y total; el recorrido en Google Maps (en tramos de nueve paradas). Migración 0072.
- [ ] Paso 2 (si hace falta): tiempos reales con el servicio de rutas de Google.

## Direcciones y stock (2026-10-24)

- [x] Separar el detalle de las direcciones: los pedidos importados (mail y planilla) traen la línea 2; los domicilios viejos se separan con revisión en Conciliar ubicaciones.
- [x] La ciudad de un lote de stock se cambia desde Cocina.
- [x] Etiquetas en el teléfono: el texto no se agranda solo (lo partía letra por letra, en vertical).
- [x] Etiquetas en la app de Android: nombres partidos entre palabras y ajuste que achica hasta que entren, aunque el sistema agrande la letra.

## Informe y hojas de ruta (2026-10-25)

- [x] Etiquetas: platos contados por tamaño (no el doble); verticales sólo Keto 400 e Intuitivos (resto en "Mostrar más"); casilla para llenar la última hoja con Keto 400.
- [x] Informe del período: hoja Pedidos sin horario/ruta/zona/notas y colores de nuevos por canal; hoja Reparto con un renglón por bulto, transferencias en $0, total en efectivo y resumen por reparto; sin "$" en tamaños.
- [x] Hojas de ruta: franja horaria en la card, reordenar arrastrando, salida y llegada en el mapa.
- [x] Quien reparte sólo ve los montos en efectivo (hoja, WhatsApp, CSV); el mensaje de WhatsApp lleva la línea 2 de la dirección.
- [x] Cancelado después de cocinarse como stock vendible: el diálogo pregunta; lo fijo se suma al lote de su variedad, el Intuitivo abre un lote con sus platos; reactivar lo devuelve. Migración 0074.

## Pedidos, clientes y temporada (2026-10-27)

- [x] Pedidos: el selector de período siempre a la vista (computadora y teléfono); al elegir uno anterior el estado pasa a "Todos", porque "Pendientes de acción" lo dejaba vacío.
- [x] "Es cliente nuevo" al crear un cliente en Nuevo pedido y al importar pedidos (mail y planilla); los contactos de planilla entran como no nuevos salvo "Son clientes nuevos".
- [x] "Es cliente nuevo" en Nuevo pedido arranca sin tildar; cada persona elige en Ajustes → Apariencia ("Al tomar pedidos") si viene tildado (`user_appearance.new_customer_is_new`, migración 0075).
- [x] Tema Halloween ([HALLOWEEN_THEME_PLAN.md](../03-features/HALLOWEEN_THEME_PLAN.md)): sólo el panel, solo del 24-oct al 1-nov (desde 2026-11-01: hasta el 31-oct), se saca en Apariencia; telarañas en las esquinas y calabaza.

## Menús (2026-10-28)

- [x] Corregir una semana publicada llega a las ciudades: guardar la general refresca sus copias (también las publicadas) sin pisar lo personalizado; con dos semanas publicadas que se pisan, gana la más reciente.

## Etiquetas, pedidos y stock (2026-10-27)

- [x] Etiquetas: "Descargar PDF" arma el PDF en el navegador (html-to-image + jsPDF, 300 ppp, A4 exacto, tipografías incrustadas) y anota la tanda como impresa; instrucciones de impresión debajo.
- [x] Nuevo pedido en pantalla ancha (≥1360px): dos columnas, cliente a la izquierda y pedido a la derecha, cuatro campos por fila.
- [x] Stock: cargar a mano un Intuitivo de un período anterior (hasta 4 meses; platos validados contra el menú de ese período; nombre en `stock_lots.notes`; vence un mes después de cargarlo). `POST /api/v1/stock-lots`.

## Pedido cancelado ya cocinado (2026-10-28) — [caso](../07-operations/CASO_2026-10-28_CANCELADO_YA_COCINADO.md)

- [x] Planillas de cocina anotadas con sus pedidos (`kitchen_sheets`, migración 0076): cambios desde la última en Cocina y volver a bajar cada una tal como salió.
- [x] Cancelar un pedido que ya salió en la planilla: aviso y "Pasar a stock" tildado de entrada.
- [x] Pasar a stock un pedido ya cancelado (`POST /api/v1/orders/:id/to-stock`).
- [x] Informe del período: hoja "Cancelados" (salió en la planilla / pasó a stock) y cancelados ya cocinados en el resumen.
- [x] Pie de la lista de Pedidos con los totales de todo lo filtrado (`summary` en `GET /api/v1/orders`).
- [x] "Editar" en el menú ⋯ de la lista de Pedidos: abre la ficha en edición (`?editar=1`).

## Estadísticas renovadas (2026-10-28) — [plan](../03-features/STATS_REDESIGN_PLAN.md)

- [x] Análisis contable por período y ciudad (`GET /api/v1/stats/periods`, `?format=xlsx`), mismo criterio que el informe del período.
- [x] Carrusel de gráficos: ingresos por día, ventas por período, cobrado/por cobrar, clientes nuevos/recurrentes, mezcla de menús.
- [x] Feed "Lo que pasó" (`GET /api/v1/stats/events`), calculado al momento.
- [x] Comparación automática con el período anterior cuando hay rango de fechas.
- [ ] Feed, etapa 2: guardar los eventos (historial), marcarlos como vistos y avisar los importantes.
- [ ] Margen: cargar costos por vianda o gastos por período.

## Nuevo pedido ordenado (2026-10-29)

- [x] Formulario en cuatro bloques (Cliente, Entrega, Pedido, Pago y origen); dos columnas desde 1200px (quién y dónde | qué y cómo), cada bloque acomoda sus campos según su ancho.
- [x] Período con botones (radio) cuando hay dos publicados: el desplegable cortaba el nombre.
- [x] Etiqueta NUEVO al lado del nombre del cliente en la lista de Pedidos.
- [x] Pantalla ancha: desde 1700px el contenido del panel se abre hasta 2400px (antes, tope de 1400px); el inicio mantiene el tope. El formulario de Nuevo pedido ya no tiene ancho máximo propio.
- [x] Etiquetas: el PDF lleva `PrintScaling=None` (una impresión salió al ~95 %).
- [x] Etiquetas: "Ajuste de la impresora" por equipo (mover X/Y en mm, estirar X/Y en %) con hoja de prueba de 24 recuadros; aun a tamaño real, una impresión salió corrida en las filas de arriba. El archivo de Illustrator de producción (210 × 294 mm, filas cada 33,75 mm, íconos corridos a mano en filas con mucho texto) confirma que se corregía a mano por impresora.
- [x] Etiquetas: nombres de plato muy largos en tres renglones a 10–9,5 pt (antes, dos renglones hasta 6 pt).
- [x] Columnas elegidas y vista tarjetas/tabla: ya se guardaban por dispositivo (`localStorage`), verificado.
