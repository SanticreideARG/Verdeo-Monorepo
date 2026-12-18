import type { helpArticles } from './schema/index.js';

/**
 * Los artículos de ayuda que trae el sistema.
 *
 * Viven acá y no dentro de `seed.ts` para poder actualizarlos solos. El seed completo también
 * escribe permisos, roles y concesiones: correrlo en producción sólo para corregir un texto de
 * ayuda arriesga pisar configuración que alguien ajustó a mano.
 *
 * Cómo se escriben (los lee Hera en el panel, `OperatorAssistant.tsx`):
 * - La categoría es una ruta: "Pedidos / Editar y cancelar" cuelga de Pedidos.
 * - `[[clave]]` enlaza otro artículo; `[texto](/app/ruta)` lleva a la pantalla.
 * - Cada artículo se gatea con el mismo permiso que la pantalla de la que habla.
 */
export const DEFAULT_HELP_ARTICLES: (typeof helpArticles.$inferInsert)[] = [
  // --- General ---------------------------------------------------------------------------------
  {
    body: 'En "Mi perfil" (tocá tu foto, arriba a la derecha) está tu cuenta: la foto, el nombre, tus roles y desde cuándo estás en Verdeo. Abajo, tus números: días en Verdeo, acciones de los últimos 30 días, pedidos que cargaste, mensajes en el chat y tu última actividad.\n\nEn "Tus datos" cambiás el nombre a mostrar. La foto se cambia tocando "Cambiar foto" (JPEG, PNG o WebP, hasta 5 MB); si no es cuadrada se recorta al centro. El correo lo cambia un administrador.\n\n"Seguridad y recuperación", en orden:\n\n1. Correo de recuperación: si te olvidás la contraseña, el enlace llega ahí. "Mandarme el enlace" lo manda ahora.\n2. Contraseña: "Cambiar contraseña" pide la actual y la nueva (mínimo 12 caracteres). Al guardarla se cierran tus otras sesiones.\n3. Formas de entrar: con email y contraseña, con tu cuenta de Google, o las dos.\n4. Sesiones abiertas: dónde está abierta tu cuenta y cuándo se usó por última vez. Si no reconocés una, cerrala.',
    category: 'General',
    key: 'general-mi-perfil',
    ordinal: 2,
    requiredPermission: null,
    title: 'Mi perfil: tu cuenta, tus números y cómo recuperar el acceso',
  },
  {
    body: 'Verdeo se organiza por secciones en el menú lateral: cada una corresponde a una parte de la operación (pedidos, cocina, clientes, reparto). Sólo ves las secciones para las que tenés permiso; si te falta acceso a algo, pedíselo a un administrador.\n\nEsta ayuda está siempre en Hera, la búho de abajo a la derecha. Podés navegarla por temas o buscar una palabra arriba.\n\nSi recién empezás, lo mejor es leer [[ciclo-vista-general]].',
    category: 'General',
    key: 'general-bienvenida',
    ordinal: 0,
    requiredPermission: null,
    title: 'Cómo está organizado Verdeo',
  },
  {
    body: 'El selector "Ciudad" de la barra de arriba decide qué ves en todo el panel: pedidos, clientes, cocina y rutas se filtran por esa ciudad.\n\nQuien tiene acceso a varias ciudades puede elegir "Todas las ciudades" para ver el total. Para cargar algo que pertenece a una ciudad —un pedido, una ruta— conviene tener elegida esa ciudad.\n\nSi no encontrás un pedido o un cliente que sabés que existe, lo primero es revisar la ciudad elegida.',
    category: 'General',
    key: 'general-ciudad',
    ordinal: 1,
    requiredPermission: null,
    title: 'La ciudad de arriba',
  },

  // --- Pedidos ---------------------------------------------------------------------------------
  {
    body: '"Pedidos" es la única pantalla de pedidos: se toman, se confirman, se buscan y se cobran en el mismo lugar. El botón "+ Nuevo pedido" abre el formulario en una ventana encima de la lista (en el teléfono, a pantalla completa), que ofrece dos formas de elegir cliente: "Buscar cliente" (por nombre o número, para clientes existentes) y "Nuevo cliente" (alta rápida con nombre y teléfono).\n\nAl elegir un cliente que ya pidió, el medio de pago y el origen se completan con los de su último pedido; se pueden cambiar. "Nuevo cliente" y "Cambiar" vacían el domicilio y lo que se había completado con el cliente anterior. Si hay varios períodos publicados, se elige en el desplegable "Período", con los 8 más recientes.\n\nDespués elegís la variedad y el tamaño. El precio depende del tamaño, no de la variedad. El medio de pago sale de la lista configurada en [Ajustes → Métodos de pago](/app/ajustes/pagos).\n\nEn un Intuitivo, los platos se eligen agrupados por menú. Si dos menús tienen un plato con el mismo nombre, aparece en los dos grupos y son platos distintos: el "Lomo con cebolla" de Keto no es el de Anti-Age. Elegí el del menú que corresponde; en la ficha y en cocina se ve como "Lomo con cebolla (Keto)".\n\nUn Intuitivo puede llevar más o menos platos que los del tamaño, y el precio se recalcula. Con más de 6 platos va en varias bolsas, con una etiqueta cada una: "Separar en 3 menús" lo parte en uno por bolsa (13 platos: 5, 5 y 3). También está al editar un pedido.\n\nLa dirección va en dos líneas. En la **línea 1**, sólo calle, número y ciudad (por ejemplo "Mitre 100, Neuquén"): es lo único que se busca en el mapa, y cualquier otra cosa mezclada hace que el buscador devuelva lugares equivocados. En la **línea 2**, todo lo demás: piso, departamento, timbre, barrio y detalles de la vivienda. La línea 2 la lee quien reparte, debajo de la dirección. Al elegir un cliente, las dos se completan con su domicilio.\n\nLa entrega arranca en el día de reparto de siempre. Si hace falta otro, "Otra fecha" abre un calendario; con un solo día de reparto en la ciudad, el calendario ya está a la vista.\n\n"Zona" y "Franja horaria" son dos campos de texto libre para anotar lo que guía el reparto (por ejemplo "Palermo" y "9 a 12 hs"). No cambian la fecha de entrega: son una nota para quien reparte, y se pueden corregir desde la ficha del pedido aunque ya esté listo. Al elegir un cliente que ya pidió, la "Zona" se completa sola con la de su último pedido, en todas las ciudades ("La del último pedido"); se puede cambiar, y lo que ya escribiste no se pisa.\n\nAl elegir un cliente que ya existe, su domicilio se completa solo, y se puede cambiar para esa entrega. Si ese domicilio ya está ubicado, abajo se ve en un mapa chico; si se escribe otra dirección, el mapa se va, porque el punto ya no corresponde.\n\nSi la dirección escrita nombra una zona de la ciudad después de la calle ("Neuquen 1466, General Roca"), el domicilio queda en la ficha del cliente en esa zona, sin elegirla. Al guardar un pedido cuya dirección todavía no está ubicada, la misma ventana ofrece "Ubicar dirección". Si no se puede deducir la zona, se elige ahí, y con eso se guarda y se ubica. El período no se pregunta: hay uno abierto por vez. Si alguna vez hay dos publicados, se elige con un botón por período, con el nombre entero.\n\nEl formulario va en cuatro bloques: **Cliente**, **Entrega** (fecha, dirección, zona y franja), **Pedido** (variedad, tamaño, unidades, stock y otras variedades) y **Pago y origen**. En pantalla ancha, Cliente y Entrega van a la izquierda y Pedido y Pago a la derecha; en el teléfono, uno abajo del otro.\n\nEl pedido queda como borrador hasta que lo confirmás: ver [[ciclo-2-pedidos]].\n\nEn las ciudades donde la Zona del pedido es la zona del domicilio (Valle y Mendoza; se cambia en Panel de control → Reparto), el campo Zona se completa solo al elegir el cliente o la "Zona del domicilio". Si escribís otra a mano, gana la tuya. Los pedidos importados la toman igual.\n\n[Ir a Pedidos](/app/pedidos)',
    category: 'Pedidos / Tomar pedidos',
    key: 'pedidos-tomar-pedido',
    ordinal: 0,
    requiredPermission: 'orders.read',
    title: 'Tomar un pedido nuevo',
  },
  {
    body: 'Los clientes también pueden pedir solos desde el formulario de la web (la página /pedido): eligen la variedad con su logo, el tamaño con su precio y el medio de pago.\n\nEsos pedidos entran pendientes de confirmar. El número junto a "Pedidos", en el menú lateral, dice cuántos están esperando.\n\nQué campos pide el formulario se ajusta por ciudad: ver [[ajustes-indicaciones]].',
    category: 'Pedidos / Tomar pedidos',
    key: 'pedidos-formulario-web',
    ordinal: 1,
    requiredPermission: 'orders.read',
    title: 'Pedidos que llegan por la web',
  },
  {
    body: 'Los pedidos que llegan por el formulario de la página llegan al correo, uno por email. En lugar de cargarlos a mano se pegan en "Pedidos" → "Importar pedidos" → "Pegar emails".\n\nSe pegan tal cual llegan, reenviados y con el encabezado, de a uno o de a muchos juntos. Se lee el celular, la dirección, el barrio, las cantidades y el mensaje del cliente. Si el mail no trae el celular en su renglón, se busca un teléfono escrito en cualquier parte del mail (por ejemplo "Mi WhatsApp: 299 549 3102" en el mensaje); se ve en el pedido antes de importar, para revisarlo.\n\nAntes de crear nada se ve cada pedido con lo que se entendió. Para cada uno:\n\n- **El cliente**: se reconoce por celular o por email, aunque el número esté escrito distinto (con +54, con 0, con 9). Si no está, se crea. Si hay nombres parecidos, elegís vos: nunca se unen solos.\n\n- **La ciudad**: se sugiere la que dice el asunto del correo ("Pedido online Capital Federal"); si no se reconoce, hay que elegirla, en el pedido o con "Ciudad para todos". Se puede cambiar, y al cambiarla el pedido se compara con el menú de esa ciudad.\n\n- **La variedad**: en los correos, "Vegan" se toma como Real (y "Vegetariano", como Vegetariano), "Paleo & Keto" como Keto y "Antiage & Detox" como Anti-Age, y el pedido avisa cómo lo tomó. Si no se reconoce en el menú de la semana, aparece un selector y hay que elegirla. No se adivina.\n\n- **El tilde de la izquierda**: un pedido destildado no se importa.\n\nDos cosas que arrancan destildadas a propósito: un pedido que el cliente **ya tiene igual** en esta semana (por si pegaste los mismos emails dos veces), y uno con una línea que no se pudo leer. Podés tildarlos si corresponde.\n\nLos formularios con todo en cero **no son pedidos**: son consultas. Aparecen abajo, con el mensaje y un botón para abrir el WhatsApp del cliente, y no se importan.\n\nLos correos no dicen cómo va a pagar el cliente: el medio de pago se elige abajo, para todos, o en cada pedido. Si falta algo para importar, el botón lo dice.\n\nLos pedidos entran como borradores, igual que los que se cargan a mano: después se confirman desde la cola. El mensaje del cliente queda como nota del pedido.\n\n[Ir a Pedidos](/app/pedidos)\n\nLa dirección del mail llega en una sola línea ("Calle 123 4B" y el barrio): el sistema separa la calle y el número (lo que se busca en el mapa) del detalle (piso, depto, barrio), que pasa a la segunda línea. En la vista previa se ven las dos y se pueden corregir.',
    category: 'Pedidos / Tomar pedidos',
    key: 'pedidos-importar-emails',
    ordinal: 2,
    requiredPermission: 'orders.create',
    title: 'Importar pedidos desde los emails de la página',
  },
  {
    body: 'Los pedidos del formulario de la web que llegan al Gmail del negocio entran solos cada 5 minutos y quedan en "Pedidos" → **Pedidos por correo para revisar**. Ninguno se crea sin que una persona lo vea. Para abrir uno, tocá "Revisar" o su fila en cualquier lugar. El cliente se busca en la ciudad del pedido (la del asunto o la del cuerpo del correo): si alguien de otra ciudad tiene el mismo nombre, celular o correo, aparece como opción con su ciudad entre paréntesis, y no se elige solo.\n\n**Entre un período y otro.** Si la ciudad ya cerró su período y el siguiente todavía no abrió, el pedido va al próximo período publicado, y el correo lo avisa ("el pedido va a DIC 3, que abre el lunes…"). Si el próximo todavía no se publicó, también lo avisa: publicá el menú o dejá el correo pendiente hasta entonces.\n\n**Correos sin pedido.** Si el formulario llegó con todo en cero, queda como consulta. "Crear cliente" abre el alta de Clientes con el nombre, el teléfono, el mail y la dirección del correo: lo revisás, elegís la zona y tocás "Crear ficha".\n\n**Ciudad.** Cada correo dice su ciudad, sacada del asunto ("de NQN" es Neuquén, "Capital Federal" es Buenos Aires). Con una ciudad elegida arriba se ven sólo los de esa ciudad; uno cuyo asunto no dice una ciudad reconocible aparece en todas, como "Sin ciudad".\n\n**Pedido:** Revisar · Aprobar · Borrar. "Aprobar" lo crea directo si no hay nada que revisar: cliente y variedad reconocidos, ciudad, medio de pago (el del último que aprobaste) y ningún pedido igual de ese cliente en el período. Si falta algo, se abre la revisión diciendo qué. Un correo que llegó dos veces se marca "Repetido" y sólo se puede revisar o borrar.\n\n**Consulta:** Revisar · Borrar. Al revisarla, "Responder con Hera" arma una respuesta con lo que escribió el cliente y el menú del período (a Hera no le llegan el nombre ni el contacto). Se corrige si hace falta, y se copia, se manda por WhatsApp con el texto escrito o se responde por email.\n\n"Borrar" saca el correo de la lista sin crear nada; el mail sigue en Gmail.\n\nTocando el título, la lista se pliega y se despliega; el navegador recuerda cómo la dejaste. La ciudad se reconoce también por su prefijo ("NQN") aunque la ciudad se haya renombrado.',
    category: 'Pedidos / Tomar pedidos',
    key: 'pedidos-por-correo',
    ordinal: 3,
    requiredPermission: 'orders.create',
    title: 'Pedidos por correo para revisar',
  },
  {
    body: 'En "Conciliar ubicaciones" (desde el Dashboard), la sección "Separar el detalle de la dirección" muestra los domicilios cargados antes de que la dirección tuviera dos líneas y que tienen el piso, el depto o el barrio mezclados con la calle ("Santa Rosa 31 Piso 12 Dpto C").\n\nPara cada uno se ve la propuesta: en la primera línea, la calle y el número (lo que se busca en el mapa); en la segunda, el detalle (para quien reparte). Se destildan los que no estén bien y "Separar" aplica el resto. También corrige los pedidos abiertos con esa misma dirección. La ubicación ya encontrada no cambia.',
    category: 'Clientes',
    key: 'clientes-separar-direcciones',
    ordinal: 5,
    requiredPermission: 'customers.read',
    title: 'Separar el piso y el depto de la dirección',
  },
  {
    body: 'En "Pedidos" podés filtrar por estado y buscar por número o cliente. Arriba de la tabla se ve cuántos pedidos coinciden, y al pie los totales.\n\nPara ordenar, tocá el encabezado de una columna: Estado agrupa por estado, Pedido por tipo de pedido, y así con cada una.\n\nEl medio de pago "Sin pago" es para lo que se cocina y se entrega sin ser una venta: pruebas, regalos, compensaciones. Al elegirlo, el pedido da $0 y pide el motivo, que queda en las notas. No aparece en Por cobrar y no tiene tilde de Cobrado; se cocina y se reparte igual, y quien reparte ve "No cobrar". Si después se cambia a otro medio, el pedido vuelve a su precio. Los clientes no lo ven en la página pública.\n\nEl tilde "Ordenar por entrega" separa la lista por fecha de entrega: un renglón destacado con cada fecha y abajo sus pedidos. Al final de cada fecha, un renglón con el "Total" del día y el "Total efectivo" (lo que tiene que volver con quien reparte); los cancelados no suman. En la cabecera del día de hoy, "Gestionar hoja de ruta" lleva a Rutas con la hoja abierta (o a Repartos, para armarla); en un día pasado, "Ver hoja de ruta" abre la hoja de ese día. Tocar un encabezado ordena adentro de cada fecha. Queda recordado en este equipo.\n\nSi elegís un período que no es el corriente, en Pedidos, Cocina o Etiquetas, queda elegido al cambiar de pantalla, y arriba aparece el aviso "Trabajando en un período no corriente" con "Volver al corriente". Se recuerda en este navegador.\n\nEl botón "Columnas" elige qué se ve en la tabla. "Exportar a Excel" baja exactamente lo filtrado.\n\nLa columna "Editar fechas" (se prende desde "Columnas" y va al lado de "Entrega") cambia la fecha de reparto desde la lista: cada pedido tiene un desplegable con los días de reparto de su ciudad. Para cambiar varios juntos, tildalos en esa columna y elegí la nueva fecha en cualquiera de ellos: cambia en todos los tildados. Si alguno no se puede (por ejemplo, de un período cerrado), se avisa cuál y los demás se cambian igual. Hace falta tener una ciudad elegida arriba.\n\nEn el teléfono los pedidos se ven como tarjetas: arriba el cliente, el estado y el menú "⋯" con todo lo que se puede hacer (ver detalle, confirmar, marcar entregado, cancelar). Arriba de la lista, el selector de dos íconos (los cuadritos son tarjetas; la grilla, columnas) cambia a la misma tabla de la computadora, más compacta: se desliza de costado, el cliente queda fijo a la izquierda, se ordena tocando el encabezado y "Columnas" elige qué se ve. El teléfono recuerda cuál elegiste.\n\nArriba de la lista, "Stock disponible" muestra lo que se puede vender ya cocinado en la ciudad elegida: lo que queda del período y lo de períodos anteriores, con su vencimiento (lo que vence en tres días o menos va primero, resaltado). Se abre y se cierra tocándolo. "Vender" abre Nuevo pedido con esa variedad ya elegida del stock: falta el cliente y la entrega. Cargar o dar de baja el stock sigue siendo en Cocina.\n\nLos estados son Borrador, Confirmado, Entregado y Cancelado. La entrega la marca quien reparte desde su enlace; uno suelto también se marca desde el "⋯".\n\n[Ir a Pedidos](/app/pedidos)\n\nEl período está arriba de todo, al lado de "Buscar", en la computadora y en el teléfono. Para ver los pedidos de un período anterior, se elige ahí (o "Todos los períodos"). Como un período anterior ya no tiene nada pendiente, el estado pasa solo a "Todos"; al volver al período actual, vuelve a "Pendientes de acción".',
    category: 'Pedidos / Ver y exportar',
    key: 'pedidos-ver-pedidos',
    ordinal: 0,
    requiredPermission: 'orders.read',
    title: 'Buscar, ordenar y exportar pedidos',
  },
  {
    body: 'En "Pedidos", con un período elegido, dentro del botón "Columnas" está "Informe del período": un Excel con todos los pedidos del período (confirmados y entregados), armado como la planilla de siempre.\n\nCon permiso para ver producción, al final trae también las dos planillas de cocina del período: "Conciliado" y "Producción" (la de lunes a viernes, igual a la hoja "Pedido" de Cocina), con lo que hay en este momento (bajarlas acá no las congela ni las anota como enviadas). Debajo del total va "Ya cocinado, de otras semanas": el stock anterior, con lo vendido en este período y lo que queda. No suma al total, porque no hay que cocinarlo.\n\nLas primeras dos hojas:\n\n- "Pedidos": un renglón por menú, con dirección, nombre, tamaño, las cinco columnas de días (la variedad de cada comida; en un Intuitivo, en negrita cursiva, el menú de cada plato en la columna de su día, un renglón por menú), venta, pago (transferencia o efectivo) y celular. A la derecha, el resumen del período por producto con el TOTAL.\n- "Reparto": tiempo de ruta, horario, zona, barrio, dirección (en una línea), nombre, tamaño, variedad (en un Intuitivo, el nombre del cliente), venta, pago y celular. Un renglón por bulto: un Intuitivo de 5 platos va en un renglón, de 6 a 10 en dos, de 11 a 15 en tres. Quien reparte sólo cobra el efectivo, así que la venta de una transferencia dice $0 y el total del día es el del efectivo. A la derecha de cada día, el resumen de ese reparto por producto.\n\nVa por día de entrega, con la barra negra del día y la de carga (el reparto y su horario). Dentro del día, en el orden de la ruta, si ya hay una; si no, por franja y zona.\n\nLa zona, en "Reparto" y en "Exportar Excel", es la "Zona" que se escribe al cargar el pedido; si el pedido no tiene, la del domicilio.\n\nEn "Reparto", el nombre y la porción van centrados en su celda, y el nombre de un especial va en negrita y cursiva.\n\nLos colores los pone el sistema: en "Pedidos", el nombre de un cliente NUEVO va en naranja si el pedido entró por mail y en marrón si entró por WhatsApp (el resto, sin color); la venta de una transferencia va en verde si está cobrada y en rojo si no (el efectivo, sin color). En "Reparto", el horario en amarillo es una franja pedida por el cliente.\n\nEl tiempo de ruta es una estimación desde que sale el reparto: la distancia por calle a velocidad de ciudad más unos minutos por parada. Sale sólo para los pedidos que están en una ruta y tienen la dirección ubicada en el mapa.',
    category: 'Pedidos / Ver y exportar',
    key: 'pedidos-informe-periodo',
    ordinal: 1,
    requiredPermission: 'orders.read',
    title: 'El informe del período (columnas largas)',
  },

  {
    body: 'En "Pedidos", el menú ⋯ de cada pedido tiene "Editar": abre el formulario en una ventana encima de la lista, sin salir de ella. También se edita desde la ficha del pedido, con "Editar pedido". Se puede modificar todo, incluidos los ítems, tanto en borrador como confirmado. El motivo del cambio es opcional: si lo escribís, queda en el historial del pedido.\n\nAl lado de los campos (arriba, en el teléfono) está el mapa con el domicilio de entrega, para chequear que la dirección esté bien antes de armar la ruta.\n\nEl campo de indicaciones para cocina sólo aparece si la ciudad las pide: ver [[ajustes-indicaciones]].\n\nDesde la lista también se llega directo: en el menú ⋯ de cada pedido, "Editar" abre la ficha ya en edición.',
    category: 'Pedidos / Editar y cancelar',
    key: 'pedidos-editar',
    ordinal: 0,
    requiredPermission: 'orders.read',
    title: 'Modificar un pedido',
  },
  {
    body: 'Cancelar un pedido pide un motivo elegido de la lista. Es lo que después permite saber cuántas entregas fallaron y por qué.\n\nUn pedido cancelado deja de contar para cocina y para la ruta, pero no se borra: sigue en el historial del cliente.\n\nSi el pedido ya se cocinó (confirmado o entregado), el diálogo ofrece "Pasar los menús a stock". Tildado, lo fijo se suma al stock de su variedad y tamaño de ese período, y un Intuitivo queda como stock propio con sus platos; se vende desde Nuevo pedido. Si después se reactiva el pedido, los menús salen del stock; si ya se vendieron, no se puede reactivar.\n\nSi el pedido ya salió en una planilla de cocina, el diálogo lo avisa y "Pasar los menús a stock" viene tildado: destildalo sólo si de verdad no se cocinó. Si un pedido se canceló sin pasar a stock y después resulta que ya estaba cocinado, abrí el pedido y usá "Pasar sus menús a stock".',
    category: 'Pedidos / Editar y cancelar',
    key: 'pedidos-cancelar',
    ordinal: 1,
    requiredPermission: 'orders.read',
    title: 'Cancelar un pedido',
  },
  {
    body: 'Un cliente "NUEVO" es el que hace su primera compra: es a quien hay que mandarle las recomendaciones para descongelar. En los pedidos vale sólo para el período en que entró: sale como nuevo en los pedidos de ese período, y en el siguiente deja de serlo solo. Si volvés a elegir aquel período, sigue saliendo como nuevo. En su ficha, el interruptor "Cliente nuevo" permite forzarlo a mano; al lado dice si está en automático o a mano.\n\nEn "Pedidos", la etiqueta NUEVO aparece al lado del nombre del cliente, sin necesidad de una columna. La columna "¿Es nuevo?" (se activa desde "Columnas") es un tilde: se marca o se desmarca al toque, sin confirmar, y vale para ese cliente en ese período. También sirve para ordenar y ver primero a los nuevos.\n\nAl crear un cliente desde Nuevo pedido, la casilla "Es cliente nuevo" viene sin tildar; cada persona puede elegir que venga tildada en Ajustes → Apariencia, "Al tomar pedidos". Al importar pedidos de mails o planillas viene tildada. Tildala o destildala según si el cliente ya compraba antes de estar en el sistema: así no se pinta como nuevo en el informe del período ni recibe las recomendaciones de la primera compra. Al importar contactos de una planilla pasa al revés: entran como clientes de siempre, salvo que se tilde "Son clientes nuevos". Después se cambia en la ficha del cliente.',
    category: 'Clientes',
    key: 'clientes-nuevo',
    ordinal: 5,
    requiredPermission: 'customers.read',
    title: 'Clientes nuevos (primera compra)',
  },
  {
    body: 'Si un pedido quedó a nombre de otro —un "nn", un cliente de relleno, el stock— se pasa al cliente real sin cancelarlo ni cargarlo de nuevo.\n\nEn la ficha del pedido, "Cambiar cliente". Buscás al cliente por nombre, teléfono o correo; si no existe, "No está: crear un cliente nuevo" lo crea con nombre y WhatsApp. Después elegís en cuál de sus domicilios se entrega, u "Otra dirección…" para escribirla.\n\nEl pedido conserva sus platos, el período, el precio, la forma de pago y el cobro, y queda en la misma ciudad (para cambiar de ciudad está "Mover a otra ciudad"). El domicilio tiene que ser de esa ciudad. Un pedido cancelado no cambia de cliente.\n\nEn el historial del pedido queda cómo estaba, y en la auditoría de qué cliente a qué cliente pasó.\n\n**Enviar a stock**: si el pedido todavía no es de nadie, en el mismo diálogo está "Enviar a stock". El pedido se cancela y sus menús quedan en Stock disponible, arriba de la lista de Pedidos, para venderlas a otro cliente con "Vender". Pide confirmarlo; si el pedido figura como cobrado, lo pide dos veces, porque el cobro queda en el pedido cancelado y hay que ver qué hacer con ese pago. Sólo para pedidos confirmados.',
    category: 'Pedidos / Editar y cancelar',
    key: 'pedidos-cambiar-cliente',
    ordinal: 3,
    requiredPermission: 'orders.edit',
    title: 'Cambiar el cliente de un pedido',
  },
  {
    body: 'Los tags son aclaraciones en pills de color, como "Sin semillas". Se ven al lado del nombre en la lista de pedidos y en las fichas.\n\n**Ponerlos**: en la ficha del pedido o del cliente, "+ Tag" agrega uno y la × lo saca. Sólo aparecen los que valen ahí: los que se aplican a pedidos o a clientes y, en un pedido, los de su ciudad.\n\n**Del cliente**: un tag del cliente marca todos sus pedidos, y en el pedido se ve con "· cliente". Se saca desde la ficha del cliente, y al sacarlo deja de verse en todos sus pedidos.\n\n**Crearlos y configurarlos**: en [Panel de control → Tags](/app/ajustes/tags) se eligen el nombre, el color, a qué se aplica, en qué ciudades vale y cómo sale en cada planilla (no sale, al final del nombre o en una columna con casilla). Un tag archivado no se ofrece más, pero lo que ya lo tenía lo sigue mostrando.',
    category: 'Pedidos / Editar y cancelar',
    key: 'pedidos-tags',
    ordinal: 4,
    requiredPermission: 'orders.read',
    title: 'Tags: "Sin semillas" y otras aclaraciones',
  },
  {
    body: 'Si un pedido o un cliente se cargó en la ciudad que no era, se mueve, sin borrar ni volver a cargar.\n\n**Un pedido**: en su ficha, "Mover a otra ciudad". Elegís la ciudad y la zona, y "Ver qué cambia" muestra el número nuevo (con el prefijo de esa ciudad), el precio y el día de reparto de allá. Recién con "Mover" se guarda. Se pueden mover los pedidos en borrador, confirmados y listos. Si la otra ciudad no ofrece alguna variedad del pedido en ese período, no lo mueve y dice cuál, para cambiarla antes.\n\n**Un cliente**: en su ficha, "Cambiar de ciudad". Elegís la ciudad y la zona; si tiene varios domicilios, la zona de cada uno. El cliente deja la ciudad anterior, sus domicilios se vuelven a ubicar en el mapa, y sus pedidos en borrador y confirmados se mueven con él en el mismo momento.\n\nLos demás datos (nombre, dirección, notas) no cambian solos: si hace falta, se corrigen a mano. En la auditoría queda de dónde a dónde se movió cada cosa.\n\n**A otro período**: si un pedido cayó en un período que no era (por ejemplo, con dos períodos abiertos, cae en el último aunque sea para un reparto pendiente del anterior), en su ficha "Mover a otro período" abre una ventana para elegir a cuál: hacia atrás o hacia adelante, entre los que tienen menú para su ciudad. Toma el menú, el precio y un día de reparto de ese período, y conserva número, cliente, domicilio y cobro. Antes de mover muestra el día y el total. Si el elegido queda más de dos períodos atrás, avisa: es cambiar semanas ya cocinadas y cobradas. Si está cerrado, ofrece reabrirlo a quien puede cerrar períodos.',
    category: 'Pedidos / Editar y cancelar',
    key: 'pedidos-mover-ciudad',
    ordinal: 3,
    requiredPermission: 'orders.edit',
    title: 'Mover un pedido o un cliente a otra ciudad',
  },
  {
    body: 'Eliminar borra el pedido del sistema: sus ítems, sus cobros y su parada de reparto. Sirve para los pedidos de prueba y los cargados por error. Se hace desde el menú "⋯" del pedido, "Eliminar". El motivo es opcional.\n\nPara borrar varios de una vez, tildalos en la lista: cada pedido tiene un tilde al principio de la fila (en el teléfono, en la tarjeta), y el del encabezado tilda o destilda todos los que se ven. Arriba aparece "N pedidos tildados" con "Eliminar" y "Destildar". Se pide un solo motivo, que vale para todos, y se borran todos o ninguno.\n\nSi fue un pedido real que no se va a entregar, conviene **cancelarlo**: queda a la vista con su motivo, deja de contar para la producción y los totales, y se puede mirar después.\n\nPueden eliminar los operadores y quien administra el sistema.',
    category: 'Pedidos / Editar y cancelar',
    key: 'pedidos-eliminar',
    ordinal: 2,
    requiredPermission: 'orders.delete',
    title: 'Eliminar un pedido',
  },
  {
    body: '"Por cobrar" (menú Pedidos) junta a los clientes que tienen pedidos sin cobrar. Un pedido pasa a ser deuda cuando su período cerró y ya pasó el día de entrega (o unos días después de la entrega, si así está en Panel de control → Cobros), si está confirmado o entregado y no está tildado como cobrado. No cuentan los borradores, los cancelados, el cliente STOCK (el stock no es una venta), los pedidos "Sin pago" ni lo dado de baja.\n\n**Pendientes y Morosos.** La pantalla abre en "Pendientes": lo sin cobrar que todavía no es deuda, los pedidos del período actual y los que todavía no se entregaron, aunque la cocina ya haya cerrado. Se cobran y se avisan igual, no suman a la deuda del cliente, y pasan solos a "Morosos" (lo que ya es deuda) cuando corresponde.\n\nSe filtra por período, por ciudad (la misma que se elige arriba) y por entrega: "Todos", "Por entregar" o "Entregados". "Exportar lista" baja un Excel con lo que se está viendo, un renglón por pedido; antes se eligen las columnas, con datos del pedido, la entrega, el cobro y el cliente.\n\nArriba está el total y cuántos clientes deben, y "Por período": lo que se debe de cada período, del más reciente al más viejo. Tocá un período para ver sólo lo de ése (o elegilo en "Período"). Se ordena por monto o por la deuda más vieja; la deuda más vieja que lo elegido en Cobros se marca en rojo.\n\nAl lado de cada cliente está su ciudad, y abajo de qué períodos es la deuda. Tocá un cliente para ver sus pedidos: número, entrega, período y estado; cuántas viandas y cuáles; medio de pago, total y lo que falta; ciudad, zona, dirección y franja; la nota del pedido, y cuándo y por dónde se cargó. Si pagó una parte de un pago dividido, dice cuánto falta. "Cobrado" lo registra igual que el tilde de Pedidos y lo saca de la lista; "Cobrar todo" hace lo mismo con todos sus pedidos. "Avisar por WhatsApp" abre el chat con el detalle de lo que debe y el total.\n\n**Dar de baja** saca una deuda de la lista sin decir que se cobró: el pedido no cambia (ni el total, ni el medio de pago, ni lo cobrado del período), así que los balances y los informes quedan igual. Sirve para los pedidos de prueba, lo incobrable o lo que se regaló. Se puede dar de baja un pedido, todo lo de un cliente, "Dar de baja este período" o "y los anteriores" (ése y todos los de antes). Antes de confirmar dice cuántos pedidos, clientes y cuánta plata, y pide el motivo; la nota es opcional. Lo hace quien puede cobrar, vale para todo el equipo y queda en la auditoría.\n\nEn "Dados de baja" está todo lo que se dio de baja: cuándo, quién y por qué. "Volver a Morosos" lo deshace.\n\nEn Panel de control → Cobros se elige desde qué período se cuenta la deuda (lo anterior no figura, sin dar de baja nada: la forma rápida de sacar los períodos de prueba), cuándo un pedido pasa a ser deuda, el aviso del inicio, desde cuántas semanas una deuda es vieja, el texto del mensaje de WhatsApp y los motivos de baja.\n\nEn la ficha del cliente se ve una línea "Debe $ … en … pedidos" cuando tiene algo pendiente; la columna "Deuda" de Clientes cuenta igual que Por cobrar.\n\n[Ir a Por cobrar](/app/por-cobrar)',
    category: 'Pedidos / Cobros',
    key: 'pedidos-por-cobrar',
    ordinal: 1,
    requiredPermission: 'payments.read',
    title: 'Por cobrar: quién debe y cuánto',
  },
  {
    body: 'El cobro se marca con el tilde de la columna "Cobrado", en "Pedidos". El paso a paso está en [[ciclo-6-cobrar]].',
    category: 'Pedidos / Cobros',
    key: 'pedidos-cobros',
    ordinal: 0,
    requiredPermission: 'orders.read',
    title: 'Dónde se marca lo cobrado',
  },

  // --- Cocina ----------------------------------------------------------------------------------
  {
    body: '"Cocina" consolida la demanda confirmada del ciclo por variedad y tamaño, separando las unidades base de las Intuitivo (que llevan su propia composición). Al entrar, elegís el período y el consolidado se calcula solo, siempre con todos los repartos del período, con lo que hay en ese momento.\n\nEn la pantalla, el bloque "Especiales" lista cada Intuitivo con el tamaño y el cliente de título ("400 Armando Arce"), abajo un plato por renglón y un renglón en blanco antes del siguiente.\n\n"Descargar planilla" baja el Excel: la primera hoja, "Pedido", tiene el formato de cocina, con un renglón por menú y tamaño (KETO 250, KETO 400… y los Intuitivos como un menú más), una columna por plato en el orden del menú (plato 1 el lunes … plato 5 el viernes) y el total de porciones abajo a la derecha. Suma lo pedido y el stock. Los Intuitivos no tienen renglón propio: cada plato elegido suma en el renglón del menú del que salió, con el tamaño del Intuitivo y en la columna de su día. Un plato con el mismo nombre en dos menús son dos platos distintos. Los Intuitivos viejos con un plato que no se sabe de qué menú vino salen en "SIN MENÚ DE ORIGEN", para resolverlos a mano. La segunda, "Conciliado", es la cuenta de menús: un renglón por menú y tamaño (el stock suma), y los Intuitivos uno por pedido, con el nombre de quien lo pidió y el tamaño, y el total al pie. Los menús van en el orden de siempre (Keto, Anti-Age, Real, Vegetariano, Intuitivos) y, dentro de cada uno, el 250 arriba y el 400 abajo. Debajo del total de las dos va el stock "Ya cocinado, de otras semanas", con lo vendido en este período y lo que queda: no suma, porque no hay que cocinarlo. Las demás hojas traen el detalle.\n\n"Informe del período" (lo ve quien ve los cobros) baja un Excel para el cierre: un resumen con lo vendido, lo cobrado y lo pendiente, en efectivo y en transferencia, y los cancelados; la plata por medio de pago; cada pedido que falta cobrar, con el cliente y su teléfono; y el stock (de la semana, vendido, y lo que pasó al stock de períodos anteriores). Se arma en el momento, así que muestra los cobros registrados hasta ahí.\n\nCada vez que exportás, eso queda guardado como el último consolidado del período (se ve debajo de los botones, con la hora). Ya no hay que tomar snapshots a mano.\n\n"Stock para el cierre" muestra cuántos menús de cada tipo se piden como stock y se suman o restan con − y +; cada toque se guarda. Los Intuitivos no van ahí.\n\nDebajo, "Sobrante de períodos anteriores": los menús que quedaron sin vender de otra semana y se quieren vender en ésta. Ya están cocinadas, así que no suman a la planilla; se venden con "Sale del stock" al cargar el pedido. Al cerrar un período, el cierre muestra lo que quedó sin vender y ofrece "Pasarlo al período siguiente para venderlo"; si no, se da de baja. También se carga o se corrige a mano con − y +.\n\nCada cocina cierra en su momento: con una ciudad elegida arriba, "Cerrar en…" cierra el período sólo en esa ciudad y las demás siguen trabajando. Con "Todas las ciudades" se cierra en todas, y al lado del título se ve cuáles ya cerraron.\n\nSi un período se cerró por error, elegí la ciudad y el período y tocá "Reabrir en…": los pedidos de esa ciudad se vuelven a poder editar, y las otras quedan como estaban. Lo que pasó al stock al cerrar queda en Cocina → Stock.\n\nEl orden de todo esto dentro de la semana está en [[ciclo-3-cocina]].\n\n[Ir a Cocina](/app/cocina)\n\nCada planilla que se descarga queda anotada con sus pedidos. Arriba del consolidado se ve la última y qué cambió desde entonces: pedidos nuevos, cancelados y cambiados. Si algo cambió, avisale a cocina. Un cancelado marcado en rojo ya estaba en la planilla y no pasó al stock: si se cocinó, entrá al pedido y usá "Pasar sus menús a stock". En "Planillas enviadas" podés volver a bajar cada una tal como salió.\n\nEn "Especiales", el botón "Copiar especiales" copia todos para mandarlos a cocina por WhatsApp: el tamaño y el cliente de título, un plato por renglón (sin espacios adelante) y un renglón en blanco entre uno y otro.',
    category: 'Cocina',
    key: 'cocina-cierre-pedidos',
    ordinal: 0,
    requiredPermission: 'production.read',
    title: 'Cierre de pedidos y producción',
  },
  {
    body: 'La sección "Etiquetas" imprime las etiquetas de producción sobre el papel Husares H34124 (A4, 24 etiquetas de 64 × 33,9 mm). No hay que configurar hoja ni formato: el papel y las etiquetas son siempre éstos.\n\nHay dos: la de plato (horizontal, con el ícono, el plato, el acompañamiento y el pie "KETO ELAB # 15-10") y la de menú (vertical, con el sello, el tamaño y la variedad; en un Intuitivo, el nombre del cliente). Elegís el período, si querés un reparto, y la fecha de elaboración. Después tildás qué grupos van en la tanda y, si hace falta, agregás etiquetas sueltas con su cantidad. Platos y menús van juntos y llenan las hojas.\n\n[Ir a Etiquetas](/app/etiquetas). Más detalle en [[ciclo-4-etiquetas]].\n\n"Descargar PDF" baja la tanda como un PDF en A4 exacto, una hoja por página, con cada etiqueta en su lugar: así no depende de cómo esté configurado el diálogo de impresión del navegador. Al imprimir el PDF, elegí "Tamaño real" o escala 100 % (nunca "Ajustar a la página") y papel A4. El PDF ya le pide al visor imprimirse a tamaño real; si igual las etiquetas de arriba salen corridas hacia abajo y las de abajo hacia arriba, la hoja se está achicando: revisá la escala y que el papel no sea Carta. Abajo del botón están los pasos para que calce en la hoja.\n\nSi aun a tamaño real las etiquetas salen corridas, cada impresora arrastra el papel a su manera: abrí "Ajuste de la impresora", imprimí la hoja de prueba (los 24 recuadros numerados) en una hoja común y ponela a contraluz sobre una de etiquetas. Si todo se corre igual, usá "Mover hacia abajo" o "Mover a la derecha" (en milímetros, negativo para el otro lado); si arriba calza y abajo no, "Estirar a lo alto" (más de 100 separa las filas, menos las junta). Repetí la prueba hasta que calce. El ajuste queda guardado en esa compu, porque es de su impresora, y corre la hoja entera al imprimir: la vista previa la sigue mostrando sin ajustar.\n\nLos nombres de plato van de 12 a 10 pt en dos renglones; un nombre muy largo pasa a tres renglones, a 10 o 9,5 pt, antes que achicarse más.',
    category: 'Cocina',
    key: 'cocina-etiquetas',
    ordinal: 1,
    requiredPermission: 'production.read',
    title: 'Generar etiquetas de cocina',
  },
  {
    body: 'El "Stock para el cierre" de Cocina es de cada ciudad: se carga con la ciudad elegida arriba, y lo que cargás en Córdoba no aparece, no se cocina ni se vende en otra. Con "Todas las ciudades" se ve la suma de lo de cada una, pero para cargar o dar de baja hay que elegir una ciudad. "Sale del stock" en Nuevo pedido vende sólo del stock de la ciudad del pedido.\n\nLo que se cocinó de más y no se vendió no se pierde: al cerrar un período pasa solo al "stock de períodos anteriores", en lotes por variedad y tamaño, con el nombre del período ("Keto 400 · Octubre 2") y su ciudad. El stock de cada ciudad va a un lote de esa ciudad; lo que la cocina hizo de más sin que fuera stock de nadie va a la ciudad que más vendió esa variedad. Al cerrar, el sistema avisa qué pasó al stock; no hay que confirmar nada.\n\nPara venderlo, en Nuevo pedido, debajo de "Sale del stock", aparece "Stock de períodos anteriores" con los lotes de la ciudad del menú elegido (sólo los de variedades que tiene ese menú) y cuántos quedan de cada uno. Se elige cuántos con − y +; pueden ir solos o junto con menús de la semana. Se cobran a precio normal y el pedido conserva por dónde entró (mail, WhatsApp). La vianda dice de qué período es en el pedido, en la lista y en la planilla de pedidos ("KETO · Octubre 2"). No suma a lo que hay que cocinar ni lleva etiqueta nueva: ya tiene la de cuando se cocinó.\n\nSi el pedido ya estaba cargado, no hace falta hacerlo de nuevo: en "Editar", "Agregar variedad" tiene un grupo "Del stock (ya cocinado)" con lo que queda en la ciudad del pedido. Se puede sumar aunque el período esté cerrado.\n\nCada lote se vende hasta un mes después de su período; después figura como vencido. En Cocina → Stock, en "Stock de períodos anteriores", se ve cada lote con lo que queda y lo vendido: si contaste distinto, se corrige con − y +, y "Dar de baja" saca lo que queda. Si un lote quedó en otra ciudad, se cambia ahí mismo, en el selector de la ciudad del lote. También llega acá lo de un pedido cancelado después de cocinarse, si al cancelarlo se eligió "Pasar los menús a stock": lo fijo, sumado al stock de su variedad; un Intuitivo, con sus platos a la vista. En Nuevo pedido, el Intuitivo del stock se elige con el Intuitivo del menú (mismo tamaño) y lleva esos platos aunque no estén en el menú de la semana.\n\nUn Intuitivo ya cocinado que no llegó solo al stock se carga a mano, al pie de "Stock de períodos anteriores": "Cargar un Intuitivo de un período anterior". Elegís el período (hasta 4 meses atrás), la ciudad, el tamaño y los platos de su menú, le ponés un nombre y la cantidad. Se vende como los demás, con el Intuitivo de la semana del mismo tamaño, vence un mes después de cargarlo y se da de baja igual.\n\nEn Cocina, la tarjeta **Stock** viene plegada: cerrada muestra cuánto hay para cocinar de más y cuántos menús de períodos anteriores. Se abre tocándola.\n\nSi un lote quedó en 0 por un toque de más en − o por "Dar de baja", no se pierde: aparece en "En 0 o dados de baja", dentro de la misma tarjeta, con su + para devolverlo.',
    category: 'Cocina',
    key: 'cocina-stock-anterior',
    ordinal: 2,
    requiredPermission: 'production.read',
    title: 'Stock de períodos anteriores',
  },

  // --- Reparto ---------------------------------------------------------------------------------
  {
    body: 'En "Rutas", con la ciudad elegida arriba, tildás las zonas y elegís la fecha y tocás "+ Proponer ruta". El sistema levanta los pedidos confirmados de ese día y esas zonas, con dirección geocodificada, y los ordena solo. Se pueden tildar varias zonas que salen en el mismo reparto (por ejemplo Neuquén y Plottier): van en una sola hoja. Sin tildar ninguna, toma toda la ciudad.\n\nSi aparece "Ruta creada, pero sin paradas", es por una de dos: no hay pedidos por repartir ese día en esa zona, o sus direcciones no están geocodificadas (se resuelve en la ficha del cliente).\n\nPodés reordenar las paradas a mano. Quien reparte la ve cuando le pasás el enlace.\n\n**Una hoja nunca es definitiva**: se puede editar y borrar siempre, y cada cambio se guarda en el momento. Borrarla no toca los pedidos: los entregados siguen entregados. "Sumar pedidos" muestra los pedidos de ese día que no están en ninguna hoja; los elegís y van al final, para acomodarlos arrastrándolos o con "Establecer orden manualmente". "Sacar" en una parada la quita de la hoja sin tocar el pedido, que queda libre para otra. Una parada ya entregada no se saca. Quien reparte ve los cambios al recargar su enlace.\n\n[Ir a Rutas](/app/reparto/rutas)',
    category: 'Reparto / Rutas',
    key: 'reparto-proponer',
    ordinal: 0,
    requiredPermission: 'routes.read',
    title: 'Proponer una ruta por zona',
  },
  {
    body: 'Una ruta propuesta que todavía no se publicó se puede tirar con "Descartar". Pide confirmación y no toca los pedidos: vuelven a quedar disponibles para otra ruta.\n\nEs lo que conviene hacer si la propuesta salió con la zona o la fecha equivocada: descartarla y proponer de nuevo.',
    category: 'Reparto / Rutas',
    key: 'reparto-descartar',
    ordinal: 1,
    requiredPermission: 'routes.read',
    title: 'Descartar una propuesta',
  },
  {
    body:
      'Cada ruta tiene un botón "Enlace para el repartidor". Genera una dirección web que abre la hoja del día en cualquier teléfono, sin usuario ni contraseña: se la mandás por WhatsApp a quien reparte y listo.' +
      '\n\nNo hay cuentas de repartidor. Quien reparte hoy puede no ser quien reparte mañana, así que lo que se entrega es el acceso a una ruta, no a un usuario del sistema. El enlace vence en 24 horas, y generar uno nuevo da de baja el anterior — si se lo pasaste a la persona equivocada, generá otro y el primero deja de abrir. "Dar de baja el enlace" lo corta sin tocar la ruta.' +
      '\n\nLa hoja se puede seguir editando después: el enlace la muestra siempre como está, así que si cambiás algo avisale a quien reparte que recargue.' +
      '\n\nVer [[reparto-sitio]] para qué ve y qué puede hacer desde ahí.\n\nEn la hoja del repartidor, en el mensaje para WhatsApp y en la planilla de la ruta sólo aparece lo que se cobra en efectivo: de un pedido por transferencia no se muestra ni el monto ni el medio. El mensaje lleva también la segunda línea de la dirección (piso, depto, timbre).',
    category: 'Reparto / Rutas',
    key: 'reparto-mensaje',
    ordinal: 2,
    requiredPermission: 'routes.read',
    title: 'El enlace para el repartidor',
  },
  {
    body:
      'El enlace abre una hoja pensada para un teléfono en una mano y una caja en la otra: una parada por tarjeta, en orden.' +
      '\n\nCada parada dice qué entregar (por ejemplo "Menú Keto 400" o "Intuitivo 250"), la dirección, cómo entrar si el domicilio tiene indicaciones, en qué horario recibe ese cliente, y cuánto cobrar o que ya está pagado. Arriba está el mapa con todas las paradas y, siempre a la vista, cuánto lleva cobrado: es lo que hay que rendir al volver.' +
      '\n\nAl confirmar una parada se elige "Entregada y cobrada" o "Entregada sin cobrar", y se puede dejar una nota ("no estaba, dejé con el vecino"). Lo cobrado queda registrado en el acto: el pedido pasa a entregado y la plata en efectivo queda para rendir.' +
      '\n\nTambién puede avisarle al cliente que va en camino o que llegó, y marcar "No se pudo entregar" eligiendo el motivo de la lista. Una parada que no se pudo entregar tiene que poder decirse ahí: si no, queda pendiente para siempre o se marca entregada, que es peor.' +
      '\n\nNo muestra apellidos, teléfonos ni el historial del cliente — el enlace viaja por WhatsApp y puede terminar en cualquier lado.' +
      '\n\nDesde el panel, mirando la ruta, ves cómo va: cuántas entregó, cuánto cobró y cuánto falta.',
    category: 'Reparto / Rutas',
    key: 'reparto-sitio',
    ordinal: 3,
    requiredPermission: 'routes.read',
    title: 'Qué ve quien reparte',
  },

  // --- Clientes --------------------------------------------------------------------------------
  {
    body: 'La ficha de cada cliente guarda direcciones, restricciones alimentarias e historial de pedidos.\n\nLa lista de Clientes dice arriba cuántos hay en total y se va cargando sola a medida que bajás.\n\nArriba de la lista:\n• "Ordenar": por nombre (de la A a la Z, lo de siempre), por último pedido, por más pedidos, por más gastado o por alta más reciente. Se recuerda.\n• "Filtros": zona, nuevos, sin pedir hace más de 2, 4 u 8 semanas, con deuda y falta ubicar. El número en el botón dice cuántos hay puestos; "Quitar filtros" los saca. El total de arriba cuenta lo filtrado.\n• "Tarjetas" o "Columnas". En Tarjetas, cada cliente muestra su zona, cuánto hace de su último pedido y, si corresponde, cuánto debe o "sin ubicar". En Columnas, una tabla con pedidos, último pedido, total gastado, deuda, zona, barrio, ciudad, domicilio y más; "Columnas" elige cuáles ver, y el pie suma lo cargado. Doble clic en una fila abre la ficha al costado; se cierra con "← Volver a la tabla" o con Escape.\n\nLa ficha tiene arriba las acciones rápidas (WhatsApp, Llamar, Copiar teléfono, Correo, Nuevo pedido) y los números del cliente: pedidos, gastado, último pedido, frecuencia y deuda. Abajo, las pestañas: "Resumen" (contacto, domicilio principal, notas internas, que se editan ahí mismo, y los últimos pedidos), "Pedidos" (todos, con filtro por período), "Domicilios", "Contactos" y "Datos" (nombre, estado, cambiar de ciudad, fusionar, eliminar y el historial de cambios). En el teléfono la ficha ocupa toda la pantalla; "← Clientes" o "atrás" vuelven a la lista.\n\nAl guardar un domicilio nuevo —al dar de alta el cliente o con "Agregar domicilio" en la ficha— se busca solo en el mapa: en la ficha aparecen los lugares encontrados, cada uno en su mapa, para confirmar el correcto. Si no se encuentra, se ubica a mano. "Actualizar ubicación" sigue para volver a buscar.\n\nEn Domicilios también aparecen las "Direcciones usadas en pedidos, sin guardar": cada una con "Ubicar dirección", que la guarda en la ficha y la busca en el mapa. En los contactos, el teléfono y el WhatsApp del mismo número van en una sola tarjeta, con "WhatsApp ↗" para abrir el chat (en la computadora, WhatsApp Web).\n\nCada domicilio lleva una zona, y la zona es la que decide de qué ciudad es el pedido. Por eso un domicilio sin zona no se puede usar para entregar.\n\nUn domicilio que ya no sirve se quita con "Eliminar" en su tarjeta. Deja de aparecer en la ficha y al cargar pedidos; los pedidos que ya tienen esa dirección no cambian.\n\n[Ir a Clientes](/app/clientes)',
    category: 'Clientes',
    key: 'clientes-ficha',
    ordinal: 0,
    requiredPermission: 'customers.read',
    title: 'Ficha de cliente',
  },
  {
    body: 'Un cliente sin pedidos se borra del todo. Uno que ya tiene pedidos no se borra: se archiva, para que su historial y los números de la semana no cambien: sus pedidos siguen ahí. Un archivado deja de aparecer en la lista de Clientes y en los buscadores de pedidos, chat y encuestas; sólo se ve en Panel de control → Clientes archivados, con un permiso aparte. Desde ahí se abre su ficha y se reactiva cambiándole el estado.\n\nEn los dos casos queda registrado en la auditoría quién lo hizo.',
    category: 'Clientes',
    key: 'clientes-eliminar',
    ordinal: 1,
    requiredPermission: 'customers.delete',
    title: 'Eliminar un cliente',
  },
  {
    body: 'En Clientes, "Importar contactos" carga una planilla CSV o Excel (.xlsx): la primera hoja, hasta 500 filas. Reconoce las columnas por su nombre aunque no sean exactos: Nombre, Celular o WhatsApp, Teléfono, Email, Dirección, Barrio, Localidad, Forma de pago y Notas.\n\n**Dónde van los domicilios.** Elegís la operación entera ("Toda la operación Neuquén") o una sola zona. Con la operación, cada domicilio va a la zona que nombra su columna Zona o, si no la hay, su Localidad (Plottier, Cipolletti…; se toleran mayúsculas, tildes y letras dobles). Si no nombra ninguna, va a la primera zona de la operación; si la columna Zona dice una zona que no existe, la fila lo avisa con ⚠. Conviene crear las zonas antes de importar. Los clientes quedan en esa operación aunque arriba esté elegida otra ciudad.\n\n**Primero se revisa.** "Revisar planilla" muestra fila por fila qué se va a crear, a qué zona va cada domicilio, y qué no se crea: "Ya existe" si coincide con un cliente cargado (por teléfono, correo, o por nombre y dirección si no trae teléfono), "Repetido" si la misma persona está más de una vez en la planilla.\n\n**Nada se pierde.** Un celular con dígitos de más o de menos se carga tal como vino y la fila lo marca con ⚠ para revisarlo. Uno demasiado corto para ser un teléfono queda en las notas del cliente, también con aviso.\n\nSin tildar "Son clientes nuevos", entran como clientes de siempre.\n\n[Ir a Clientes](/app/clientes)',
    category: 'Clientes',
    key: 'clientes-importar',
    ordinal: 2,
    requiredPermission: 'customers.create',
    title: 'Importar clientes desde una planilla',
  },
  {
    body: 'En "Encuestas" armás un cuestionario con preguntas de texto libre o de opciones. Se puede mandar de dos formas:\n\n- A un cliente puntual: un enlace y un QR de un solo uso.\n- Con un enlace abierto: cualquiera que lo tenga responde una vez, sin iniciar sesión, y termina en una página de agradecimiento.\n\nLos resultados agregados, sin identificar quién respondió qué, están en "Resultados" de cada encuesta. Una encuesta que ya no sirve se puede eliminar.\n\n[Ir a Encuestas](/app/encuestas)',
    category: 'Clientes / Encuestas',
    key: 'clientes-encuestas',
    ordinal: 0,
    requiredPermission: 'surveys.read',
    title: 'Encuestas a clientes',
  },

  // --- Ajustes ---------------------------------------------------------------------------------
  {
    body: 'En [Ajustes → Zonas geográficas](/app/ajustes/zonas) están las ciudades y sus zonas. Cada ciudad tiene su prefijo de pedido (por ejemplo MZA-00001) y su WhatsApp de contacto.\n\nUna ciudad nueva necesita al menos una zona antes de poder cargar domicilios, y el menú de la semana distribuido con sus precios antes de poder vender.\n\nUna zona que ya no se usa se desactiva y, una vez desactivada, se puede eliminar. Al eliminarla, elegís a qué zona activa de la misma ciudad pasan sus domicilios, sus pedidos y los clientes que la tenían como preferida; los barrios se juntan con los de esa zona. Sirve, por ejemplo, para unificar varias zonas en una sola.\n\n**Renombrar.** Una ciudad se renombra con "Renombrar" en su tarjeta; una zona, tocándola y cambiando el "Nombre" en sus datos. Cambia sólo el nombre que se ve: el prefijo de pedidos y el identificador quedan, así que los pedidos, los enlaces y la página pública siguen funcionando. El importador de clientes reconoce la columna Zona por este nombre, así que conviene renombrar antes de importar.\n\n**Nombre corto.** En los datos de la zona, "Nombre corto (opcional)" es como la lee el equipo: por ejemplo "SUR" para "Neuquén Sur". Se ve en la columna Zona de Pedidos (también en los pedidos ya cargados), en las hojas de ruta, en Por cobrar y en los domicilios de Clientes. Los clientes, el mapa y el importador siguen usando el nombre completo. Vacío, se ve el completo; dos zonas de la misma ciudad no pueden tener el mismo.',
    category: 'Ajustes',
    key: 'ajustes-ciudades-zonas',
    ordinal: 0,
    requiredPermission: 'sites.read',
    title: 'Ciudades y zonas',
  },
  {
    body: 'La lista de "Medio de pago" que se ve al tomar un pedido —y en el formulario de la web— se arma en [Ajustes → Métodos de pago](/app/ajustes/pagos).\n\nSacar un método de la lista no cambia los pedidos que ya lo tenían.',
    category: 'Ajustes',
    key: 'ajustes-medios-pago',
    ordinal: 1,
    requiredPermission: 'payments.read',
    title: 'Métodos de pago',
  },
  {
    body: 'En Halloween, del 24 al 31 de octubre, el panel se viste solo para la ocasión: negro, naranja y verde, con telarañas en las esquinas y una calabaza al lado del logo.\n\nEncima del tema que tengas elegido: cuando termina la temporada vuelve el tuyo. Si no lo querés, sacalo con el botón "Apariencia" de la barra (o en Ajustes → Apariencia), en "Temporada". Se recuerda en ese equipo hasta que termina esa temporada.\n\nVerano ya no se pone solo: quedó como un tema más, para elegir todo el año (claros: celeste arriba y blanco abajo, letras negras, íconos verdes y un brillo naranja al pasar el mouse). Los colores de Halloween sin adornos son el tema "Calabaza" (oscuros).\n\nTambién hay dos temas con los colores del logo: "Hoja" (claro: crema, verde hoja y un toque mostaza) y "Lima" (oscuro: negro, azul noche y amarillo lima).\n\nNo cambia nada de lo que se imprime ni lo que ven los clientes: etiquetas, planillas y la página pública quedan iguales.',
    category: 'Ajustes',
    key: 'ajustes-tema-temporada',
    ordinal: 9,
    requiredPermission: null,
    title: 'El tema de temporada (Halloween) y los temas Verano, Hoja y Lima',
  },
  {
    body: 'En [Ajustes → Menú personalizado](/app/ajustes/menu) cada ciudad tiene dos interruptores:\n\n- Intuitivo: si se ofrece o no en esa ciudad.\n- Indicaciones alimentarias: "Pedir indicaciones" muestra el campo en el formulario y en el pedido; "No pedir indicaciones" lo saca de todos lados.',
    category: 'Ajustes',
    key: 'ajustes-indicaciones',
    ordinal: 2,
    requiredPermission: 'production.read',
    title: 'Intuitivo e indicaciones por ciudad',
  },
  {
    body: 'Hera, en la web pública, se configura en [Ajustes → Asistente de la web](/app/ajustes/asistente): qué opciones ofrece, qué responde cada una y a qué WhatsApp deriva.\n\nLos cambios quedan en borrador hasta que los publicás. Ahí mismo se ve cuántas veces se tocó cada opción.',
    category: 'Ajustes',
    key: 'ajustes-asistente-web',
    ordinal: 3,
    requiredPermission: 'cms.read',
    title: 'El asistente de la web',
  },

  {
    body: 'Hera está en [Hera IA](/app/ia/workbench), para todos los que tienen permiso de IA. Arriba está el cuadro para **preguntarle directo**, sin elegir nada: por ejemplo, "¿cuánto efectivo hay que rendir hoy?" o "¿cómo paso un pedido a stock?". Debajo están las tareas armadas:\n\n- **Mensajes:** pegás el mensaje de un cliente en el cuadro grande ("Pegar el texto") y Hera lo analiza, arma la respuesta, lo pasa a la ficha del pedido, responde un reclamo o resume una conversación.\n- **Período:** con un clic en "Generar" arma el análisis del período, la lista de pendientes antes del cierre, las tendencias, los cobros, las cancelaciones, el stock, el reparto de hoy o el resumen para cocina.\n- **Comunicación:** el texto del menú, una oferta del stock, un aviso de cambio, un recordatorio de pago o mejorar un texto.\n\nEl **total a rendir** son los pedidos en efectivo del reparto de hoy, sin cancelados, en la ciudad elegida arriba de todo. Los importes los ve quien tiene permiso de cobros, como operadores y superadmins.\n\nCada respuesta tiene **Copiar**, y abajo dice de qué período y ciudad son los datos que usó. Podés seguir la conversación ("más corto", "agregá el precio") y cambiar de modo en el medio. La ciudad es la elegida arriba de todo; el período se elige al costado del búho.\n\nAl búho no le llegan nombres, teléfonos ni domicilios de los clientes: los datos del sistema van sumados. Al pegar un mensaje, la opción "Ocultar teléfonos, correos y documentos" viene marcada; los nombres no se detectan, así que si no hacen falta, sacalos.\n\nLa conversación dura mientras la pestaña esté abierta. Cada persona tiene 150 consultas por día.',
    category: 'Inteligencia',
    key: 'ia-buho',
    ordinal: 1,
    requiredPermission: 'ai.use',
    title: 'El búho: analizar mensajes y preguntar sobre la operación',
  },

  // --- Avisos ----------------------------------------------------------------------------------
  {
    body: 'Avisar a los clientes es a mano: el aviso sale de tu WhatsApp, no del sistema. "Avisos" no manda nada — lleva la cuenta de a quién ya se le avisó, que es lo que se pierde cuando son cien.\n\nArriba elegís el período, cuál de los mensajes guardados querés mandar y, si querés, una zona. Abajo aparece una tarjeta por pedido confirmado, con el texto ya armado con los datos de ese cliente.\n\n"Abrir WhatsApp y marcar" abre el chat con el texto escrito y marca la fila como avisada en el mismo gesto: apretás enviar en WhatsApp y volvés. Si alguien no tiene WhatsApp cargado, el botón no está y queda "Copiar texto"; el número se completa en la ficha del cliente.\n\n"Saltear" sirve para los que decidís no avisar, y deja constancia de que fue una decisión y no un olvido.\n\nEl tilde "Sólo los que faltan" viene puesto. Destildalo para repasar la vuelta entera y ver que no quedó nadie.\n\nLos textos se escriben una vez: ver [[avisos-plantillas]].\n\n[Ir a Avisos](/app/avisos)',
    category: 'Avisos',
    key: 'avisos-mandar',
    ordinal: 0,
    requiredPermission: 'messages.templates.use',
    title: 'Avisar a los clientes por WhatsApp',
  },
  {
    body: 'Los avisos que se mandan todas las semanas se escriben una vez, en [Panel de control → Mensajes guardados](/app/ajustes/plantillas).\n\nDonde va un dato del pedido se pone una variable, y el sistema la reemplaza por cliente: el nombre, el número de pedido, el total, la fecha de entrega, la zona, la ventana de reparto, el medio de pago, la ciudad. No hace falta escribirlas a mano — hay un botón por cada una.\n\nAbajo del formulario se ve cómo va a quedar el mensaje con valores de ejemplo. Conviene leerlo antes de guardar: es la forma de darse cuenta de que la oración no cierra.\n\nSi un dato no está cargado para un cliente, esa parte del mensaje desaparece en lugar de quedar escrita a medias.\n\nUn mensaje que ya no se usa se destilda en "En uso": deja de aparecer en Avisos, pero los que ya mandaste siguen anotados.',
    category: 'Avisos',
    key: 'avisos-plantillas',
    ordinal: 1,
    requiredPermission: 'messages.templates.use',
    title: 'Escribir los mensajes guardados',
  },
  // --- Administración --------------------------------------------------------------------------
  {
    body: 'En "Usuarios" se da de alta al equipo, se le asigna un rol y las ciudades en las que trabaja. El rol define los permisos. Si alguien necesita algo puntual que su rol no tiene, se agrega como excepción de permisos, en la sección plegable de su ficha.\n\n**Ciudades.** En la ficha de cada persona, "Ciudades" dice qué ciudades ve en el selector de la barra (pueden ser varias) y con cuál entra ("Entra con esta"). Un rol que ve todas las ciudades no las necesita. Una cuenta sin ninguna ciudad y sin ese rol no entra a los datos: ve "Sin ciudad asignada" en la barra.\n\n[Ir a Usuarios](/app/usuarios)',
    category: 'Administración',
    key: 'admin-usuarios',
    ordinal: 0,
    requiredPermission: 'users.read',
    title: 'Usuarios, roles y permisos',
  },
  {
    body: 'Auditoría muestra cada mutación relevante del sistema (quién, qué, cuándo) con filtros por entidad, acción y fecha. Es de sólo lectura: registra lo que otros servicios ya escriben, no permite modificar nada.\n\n[Ir a Auditoría](/app/auditoria)',
    category: 'Administración',
    key: 'admin-auditoria',
    ordinal: 1,
    requiredPermission: 'audit.read',
    title: 'Auditoría del sistema',
  },
  {
    body: 'El Panel de control reúne todo lo que se configura o se audita: zonas, días de reparto, menú personalizado, métodos de pago, usuarios, correo, WhatsApp, mensajes guardados, chat, inteligencia artificial, los contenidos del sitio, la auditoría, el estado del sistema, las direcciones y los respaldos. Se entra desde "Panel de control" en el menú. Cada quien ve las secciones que su rol alcanza: los operadores ven ciudades, zonas, reparto, direcciones, tags, cobros y apariencia; el resto es de quien administra el sistema.\n\nEn la computadora, el menú de secciones está siempre a la izquierda, y "Panel de control" vuelve a la última que abriste.\n\nEn el teléfono, "Panel de control" abre un inicio con todas las secciones como tarjetas, cada una con una línea que dice qué se hace ahí. Arriba hay un buscador que entiende las palabras con que se pregunta: probá "resend" para el correo, "radio" para las zonas, "contraseña" para los usuarios o "copia" para los respaldos. Adentro de una sección, "‹ Panel de control" vuelve al inicio, "Cambiar de sección" abre una lista con todas, y las secciones del mismo grupo aparecen como fichas que se deslizan para saltar de una a otra.\n\nCada sección pide además su propio permiso: si no ves una, no la tenés habilitada. Tu apariencia (tema, tipografía, tamaño de letra) la cambia cualquiera, también desde el botón "Apariencia" de la barra.\n\n[Ir al Panel de control](/app/ajustes)',
    category: 'Administración',
    key: 'admin-panel-control',
    ordinal: 0,
    requiredPermission: 'settings.access',
    title: 'El Panel de control: dónde está cada ajuste',
  },
  {
    body: '"Contabilidad" (antes "Estadísticas") es sólo para superusuarios. Resume pedidos y ventas por período, ciudad y menú. Los cancelados y los pedidos de stock no suman en ningún lado. Los menús se agrupan por nombre sin importar mayúsculas: "Menú Keto" y "MENÚ KETO" cuentan como el mismo.\n\nArriba están los indicadores. Con "Desde" y "Hasta" cargados, cada uno se compara solo con el mismo largo de tiempo justo antes.\n\nEl carrusel pasa los gráficos solo: ingresos por día, ventas por período, cobrado y por cobrar, clientes nuevos y recurrentes, y la mezcla de menús. Se frena con el mouse encima o con el botón de pausa, y se maneja con las flechas.\n\n"Lo que pasó" muestra lo que conviene mirar del período en curso: récords, un menú que pasó la mitad o que cayó, lo que falta cobrar cerca del cierre, clientes de siempre que no pidieron, hitos y cancelados ya cocinados que no pasaron al stock.\n\nAbajo, el análisis contable: una fila por período y ciudad con bruto, descuentos, neto vendido, cobrado, por cobrar y cancelados (que no suman). Con todas las ciudades elegidas, "Agrupar por ciudad" junta los períodos de cada ciudad bajo su subtotal.\n\nEn la pestaña "Reportes inteligentes" elegís qué mirar (panorama general, ventas, cobros, ciudades o menú), el rango, la ciudad y, si querés, una pregunta ("¿qué ciudad creció más?"). La IA configurada escribe un reporte corto con lo que dicen los números. Los números los calcula el sistema con el mismo criterio que esta pantalla: la IA sólo los ordena y los explica. Con "Desde" y "Hasta" compara contra el mismo tiempo justo antes. Hay hasta 30 reportes por persona y por día; "Copiar" lo lleva al portapapeles. Da lo mismo que el informe del período. Tocá una fila para ver el detalle por medio de pago, y "Descargar Excel" para bajarlo.\n\n[Ir a Estadísticas](/app/estadisticas)',
    category: 'Administración',
    key: 'admin-estadisticas',
    ordinal: 2,
    requiredPermission: 'stats.read',
    title: 'Contabilidad',
  },

  /*
   * El ciclo semanal, paso a paso.
   *
   * Es la única categoría que cuenta un proceso y no una pantalla: cada paso vive en un lugar
   * distinto de la app, y lo que se pierde sin esto es el orden y por qué ese orden. Va primero
   * en la lista de categorías (ordinal 0 en cada artículo, orden entre artículos por número de
   * paso) para que sea lo primero que encuentre alguien que recién entra.
   */
  {
    body: 'Una semana de Verdeo va de armar el menú a cobrar el último menú, y los pasos tienen un orden que conviene respetar: cada uno usa lo que dejó el anterior.\n\n1. Configurar la semana y publicarla.\n2. Tomar pedidos y confirmarlos.\n3. Cerrar y consolidar producción.\n4. Imprimir etiquetas.\n5. Armar la ruta de reparto.\n6. Marcar lo cobrado.\n\nLos artículos que siguen explican cada paso. Si algo salió mal, casi siempre es porque un paso se hizo antes que el anterior: por ejemplo, generar la ruta antes de confirmar los pedidos deja la ruta vacía.\n\nEmpezá por [[ciclo-1-configurar]].',
    category: 'Ciclo semanal',
    key: 'ciclo-vista-general',
    ordinal: 0,
    requiredPermission: null,
    title: 'Cómo es una semana, de principio a fin',
  },
  {
    body: 'El botón para armar una semana está dentro de "Períodos", arriba a la derecha. Ahí cargás el período completo: el alias con el que vas a reconocerlo, la apertura (desde cuándo se toman pedidos), el parcial de cocina y el cierre.\n\nDespués van los precios por tamaño y las variedades, con sus cinco platos cada una. El precio depende del tamaño y no de la variedad: dos variedades del mismo tamaño valen lo mismo. Si ofrecés Intuitivo, se arma solo con los platos publicados esa semana.\n\nAl publicar, la semana se lleva sola a todas las localidades activas. No hace falta repetir la carga por ciudad. Por ciudad se ajustan los precios, en [Precios por ubicación](/app/menus/precios), y las fechas: al editar la semana de una ciudad se le puede cambiar la apertura, el parcial de cocina o el cierre, y vale sólo para esa ciudad. Arriba del formulario se avisa cuando una ciudad tiene fechas distintas de las demás. Si después se cambian las fechas de la semana general, llegan a las ciudades que no tienen fechas propias; las propias se respetan.\n\nMientras la semana esté en borrador nadie puede pedir de ella. Publicarla es lo que la abre.\n\n[Ir a Configurar la semana](/app/menus/nuevo) · Sigue: [[ciclo-2-pedidos]]\n\nAl publicar, la semana se copia a cada ciudad, y la venta usa la copia de la ciudad. Si después hay que corregir algo (un plato, un precio, una variedad), se corrige en la semana general y se guarda: la corrección llega sola a las copias de las ciudades, también a las ya publicadas. Lo que una ciudad haya cambiado a mano en su copia no se pisa. Los pedidos ya cargados conservan lo que se les cobró.',
    category: 'Ciclo semanal',
    key: 'ciclo-1-configurar',
    ordinal: 1,
    requiredPermission: 'production.generate',
    title: 'Paso 1 — Configurar y publicar la semana',
  },
  {
    body: 'Los pedidos entran en "Pedidos", con el botón "+ Nuevo pedido". Cada uno arranca como borrador: queda guardado pero todavía no cuenta como demanda.\n\nConfirmarlo es lo que lo mete en la producción de la semana. Hasta que no lo confirmes, cocina no lo ve y la ruta no lo levanta.\n\nSe puede editar todo —incluidos los ítems— tanto en borrador como confirmado: ver [[pedidos-editar]]. Cancelar pide un motivo de la lista: ver [[pedidos-cancelar]].\n\n[Ir a Pedidos](/app/pedidos) · Sigue: [[ciclo-3-cocina]]',
    category: 'Ciclo semanal',
    key: 'ciclo-2-pedidos',
    ordinal: 2,
    requiredPermission: 'orders.read',
    title: 'Paso 2 — Tomar pedidos y confirmarlos',
  },
  {
    body: 'En "Cocina" generás el consolidado del ciclo: cuántas unidades de cada variedad y tamaño hay que producir, más las Intuitivo una por una con su composición y las restricciones alimentarias marcadas aparte.\n\nSe mira las veces que haga falta: el consolidado es siempre el de ahora, y cada vez que descargás la planilla, queda guardada como la última. El stock que se cocina de más se carga ahí mismo con − y +, y después se vende desde la carga de pedidos con "Sale del stock".\n\n[Ir a Cocina](/app/cocina) · Sigue: [[ciclo-4-etiquetas]]',
    category: 'Ciclo semanal',
    key: 'ciclo-3-cocina',
    ordinal: 3,
    requiredPermission: 'production.read',
    title: 'Paso 3 — Cerrar y consolidar producción',
  },
  {
    body: 'En "Etiquetas" se imprimen las etiquetas de producción sobre el papel Husares H34124: A4, 24 etiquetas de 64 × 33,9 mm, 3 columnas por 8 filas. El sistema usa ese papel y sus márgenes, sin opciones.\n\nHay dos series:\n\n- Platos (horizontales): el ícono, el nombre del plato en mayúsculas, el acompañamiento en cursiva (lo que va después de "|" o "/" en el nombre). Los nombres salen limpios: sin el "*" del principio ni el "(k)" o "(v)" del final y el pie con la variedad y la fecha de elaboración, "VEGETARIANO ELAB # 15-10". Se agrupan por variedad.\n- Menús (verticales): el sello de Verdeo, el tamaño ("400 Kcal") y la variedad. Se agrupan por variedad y tamaño. El Intuitivo lleva el nombre del cliente y el tamaño, con una etiqueta por bolsa: hasta 6 platos, una; de 7 a 12, dos; de 13 a 18, tres. Dos Intuitivos en un pedido van en bolsas separadas. Si lo armás distinto, se corrige con − y +.\n\nCómo se arma la tanda:\n\n1. Elegí el período y, si querés, un reparto. La fecha de elaboración arranca en hoy.\n2. Tildá los grupos que van (arrancan sin tildar; "Todos" y "Ninguno" en cada serie). Los platos de cada Intuitivo forman su propio grupo, con el nombre del cliente, y cada plato lleva en el pie el menú del que viene (KETO, REAL, ANTIAGE, VEGETARIANO), nunca "Intuitivo". Con − y + al lado de cada grupo le sacás o le agregás etiquetas: las de más repiten las del grupo y, como las sueltas, no se anotan como impresas.\n3. En "Sueltas" agregás una etiqueta con su cantidad: para reponer una que se rompió o completar los lugares libres de la última hoja. Para eso también está la casilla "Llenar la última hoja con", que completa los lugares libres con verticales Keto 400 o Keto 250, según elijas.\n4. "Empezar en la posición" sirve para aprovechar una hoja ya usada: las posiciones van de izquierda a derecha y de arriba hacia abajo, de 1 a 24.\n5. La fecha de elaboración, que va en el pie de los platos, arranca en el jueves del período elegido. Para una tanda puntual se cambia a mano, y "Usar la del período" la devuelve. En "Cambiar el día por defecto" se elige otro día de la semana o se corre una o más semanas.\n6. Las viandas vendidas del stock de semanas anteriores llevan una vertical con el nombre de quien las compra, como un Intuitivo, siempre a la vista: el tamaño (250 Kcal) y el nombre, sin fecha de elaboración ("Cristian · 250 Kcal · stock"). Si alcanza la etiqueta de cuando se cocinó, en la ficha del pedido se desmarca "Etiqueta con el nombre de…". En Cocina también aparecen en "Especiales", con el nombre y de qué stock son, marcadas "ya cocinado": se arman aparte, pero no suman a lo que hay que cocinar.\n\nLa vista previa es la misma hoja que se imprime. Al pasar el mouse por una etiqueta aparece una "×" para sacarla de la tanda; "Volver a ponerlas" las devuelve. Al apretar "Imprimir" se abre el diálogo de impresión con la hoja: imprimí al 100 % ("Tamaño real", sin ajustar a la página) y sin márgenes.\n\nLo impreso queda anotado por período. Si la tanda tiene etiquetas que ya se imprimieron (en la vista previa van marcadas en naranja), antes de imprimir el sistema avisa cuántas y desde cuándo, y elegís imprimir sólo las nuevas o todas igual. Las sueltas no se anotan: son reposiciones a propósito.\n\nEl generador anterior, con sus ajustes de hoja y formato, sigue andando en "Versión anterior" (arriba a la derecha). Desde la ficha de un pedido se pueden reimprimir sus etiquetas con ese formato.\n\nSigue: [[ciclo-5-rutas]]\n\nLos platos se cuentan por variedad y tamaño: "Platos KETO 400" y "Platos KETO 250" son grupos distintos. En "Menús (verticales)" se ven el Keto 400 y los Intuitivos (cada uno con el nombre del cliente y el tamaño); el resto de las verticales, con "Mostrar más". Si a la última hoja le quedan lugares libres, la casilla "Llenar la última hoja con Keto 400" los completa con verticales Keto 400, para no tirar etiquetas en blanco.',
    category: 'Ciclo semanal',
    key: 'ciclo-4-etiquetas',
    ordinal: 4,
    requiredPermission: 'production.read',
    title: 'Paso 4 — Imprimir las etiquetas',
  },
  {
    body: 'En "Rutas" proponés una ruta por zona y fecha, con la ciudad elegida arriba. El sistema levanta los pedidos confirmados de ese día con dirección geocodificada y los ordena solo. Podés reordenar las paradas a mano; quien reparte la ve cuando le pasás el enlace.\n\nArriba de cada ruta, y en la hoja de quien reparte, está el total de plata partido en efectivo y transferencia, y las transferencias en cobradas y sin cobrar: lo que vuelve en mano y lo que hay que ir a buscar al banco. Una transferencia cuenta como cobrada cuando el pedido tiene el tilde de "Cobrado".\n\nEl detalle, en tres partes: [[reparto-proponer]], [[reparto-descartar]] y [[reparto-mensaje]].\n\n[Ir a Rutas](/app/reparto/rutas) · Sigue: [[ciclo-6-cobrar]]\n\nCada ruta muestra de dónde sale y adónde vuelve (las de la ciudad, en Ajustes → Reparto, salvo que las cambies en la ruta con "Cambiar salida, llegada u hora"), el recorrido estimado y, en cada parada, la franja horaria del pedido y los minutos desde la parada anterior. Con la hora de salida cargada, cada parada dice a qué hora se llega, estimado. La estimación es por distancia y sin tránsito: sirve para armar las franjas. Para los tiempos reales, "Abrir el recorrido en Google Maps" abre la ruta entera en Maps (en tramos de nueve paradas si es larga).\n\nPara ordenar una ruta en borrador de una sola vez, tocá "Establecer orden manualmente" y después los puntos del mapa en el orden del recorrido: el primero que tocás es la parada 1, y así hasta elegirlas todas. Una parada sin ubicación, o tapada por otra, se elige desde la lista de al lado. "Deshacer" saca la última, y nada cambia hasta tocar "Guardar orden".\n\nPara cambiar el orden de las paradas, se arrastra cada una por su manija (⠿), con el mouse o con el dedo; con el teclado, la manija se mueve con las flechas. En el mapa, la salida (S) y la llegada (L) son el primer y el último punto del recorrido.',
    category: 'Ciclo semanal',
    key: 'ciclo-5-rutas',
    ordinal: 5,
    requiredPermission: 'routes.read',
    title: 'Paso 5 — Armar y publicar la ruta',
  },
  {
    body: 'En "Pedidos" hay una columna "Cobrado" con un tilde. Es todo el circuito de cobro: se marca cuando entró la plata, y queda registrado quién lo marcó y cuándo. Antes de cambiarlo, en los dos sentidos (de pendiente a cobrado y al revés), el sistema pregunta si estás segura, con el cliente y el monto; lo mismo en Por cobrar.\n\nEl "Medio de pago" de cada pedido es otra cosa: es cómo se acordó cobrar (efectivo, transferencia), y se elige al tomar el pedido. Que esté acordado no quiere decir que esté cobrado.\n\nSi paga una parte en efectivo y otra por transferencia, elegí "Dividido" en el medio de pago: al cargar el pedido, o desde la lista con "Dividido…". Escribís cuánto va en efectivo y el resto va por transferencia. En "Cobrado" aparece un tilde por cada parte ("Efectivo $ 10.000", "Transferencia $ 20.000"), y el pedido queda cobrado cuando están las dos. Quien reparte cobra sólo la parte en efectivo, y al confirmar ese cobro desde su enlace la parte en efectivo queda tildada. Si después cambia el total, la transferencia se ajusta sola. Para volver a un solo medio, elegilo en el selector.\n\nSi la columna no se ve, activala desde el botón "Columnas".\n\n[Ir a Pedidos](/app/pedidos)',
    category: 'Ciclo semanal',
    key: 'ciclo-6-cobrar',
    ordinal: 6,
    requiredPermission: 'orders.read',
    title: 'Paso 6 — Marcar lo cobrado',
  },
];

/**
 * Artículos que ya no corresponden porque se sacó lo que explicaban. `db:seed-help` los desactiva
 * (no los borra: si vuelve la función, vuelve el artículo).
 *
 * - pedidos-apellidos (2026-12-05): se sacó "Ocultar apellidos" de las columnas de Pedidos.
 */
export const RETIRED_HELP_ARTICLE_KEYS: readonly string[] = ['pedidos-apellidos'];
