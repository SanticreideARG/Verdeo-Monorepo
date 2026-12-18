/**
 * Las novedades del sistema para el feed del tablero (DASHBOARD_FEED_PLAN.md, "Novedades del
 * sistema"): un resumen de lo que cambió, para que el equipo se entere sin leer el repositorio.
 *
 * Se publican con `pnpm db:seed-release-notes` (con `--produccion` en producción), después de la
 * migración que las acompaña. Cada una se publica una sola vez: el script saltea las que ya están
 * (mismo texto, sin borrar). Para una novedad nueva, se agrega al final de la lista.
 */
export interface ReleaseNote {
  body: string;
  /** Para nombrarla en la salida del script y en los tests. */
  key: string;
}

export const RELEASE_NOTES: readonly ReleaseNote[] = [
  {
    key: '2026-10-19-pedidos',
    body: `Pedidos, más cómodos:
• Dos campos nuevos en cada pedido: día de reparto y franja horaria.
• En el teléfono, la lista de pedidos se lee en tarjetas.
• El domicilio va en dos renglones: calle y número, y el detalle (piso, barrio, referencia).
• La dirección que se carga en un pedido queda guardada en la ficha del cliente.`,
  },
  {
    key: '2026-10-20-cocina-cobros',
    body: `Cocina y cobros:
• Cocina más simple: la planilla en el formato de siempre y el stock se carga con − y +.
• Los platos del Intuitivo dicen de qué menú vienen, aunque se llamen igual en dos menús.
• "Por cobrar" (en Pedidos) junta lo que quedó sin cobrar de períodos cerrados, por cliente.`,
  },
  {
    key: '2026-10-21-chat',
    body: `Chat interno: conversaciones entre el equipo, con la foto de perfil de cada uno. Se abre desde el globito de la barra de arriba.`,
  },
  {
    key: '2026-10-22-periodo',
    body: `Cierre del período y reparto:
• La hoja "Conciliado" sale en el formato de la planilla, con el stock.
• La fecha de entrega se elige libre al cargar un pedido.
• Cliente NUEVO: se marca solo (primer pedido) y se puede cambiar en la ficha. Columna "¿Es nuevo?" en Pedidos.
• El sobrante de un período pasa al siguiente y se vende primero.
• La ruta del día separa efectivo y transferencia, y las transferencias cobradas de las que faltan.
• Al cerrar el período sale un informe en Excel.
• Las zonas desactivadas se pueden borrar, pasando sus pedidos y domicilios a otra zona.`,
  },
  {
    key: '2026-10-23-etiquetas',
    body: `Etiquetas 2.0: las etiquetas de producción, iguales a las de Illustrator, sobre el papel Husares H34124 (24 por hoja), sin configurar nada.
• Platos (horizontales) y menús (verticales), en la misma tanda.
• Grupos tildables con − y + para sumar o restar, sueltas con cantidad y "Empezar en la posición" para aprovechar una hoja usada.
• Lo impreso queda anotado: si algo se va a imprimir dos veces, avisa antes.
• Imprimir al 100 % ("Tamaño real") y sin márgenes.
El generador anterior sigue en "Versión anterior".`,
  },
  {
    key: '2026-10-23-orden-informe',
    body: `Un orden para todo: Keto 400, Keto 250, Antiage, Real, Vegetariano e Intuitivos, en planillas, etiquetas, informes y formularios.

Nuevo "Informe del período" (Pedidos → Columnas): el Excel de pedidos en columnas largas, como la planilla de siempre, con la hoja de Reparto. Un renglón por vianda, por día y en el orden de la ruta, con tiempo estimado de ruta, colores (naranja = nuevo, verde/rojo = cobrado o no, amarillo = franja pedida) y totales.`,
  },
  {
    key: '2026-10-24-rutas-etiquetas',
    body: `Rutas, etiquetas y pedidos:
• Rutas: cada ruta muestra de dónde sale y adónde vuelve (se configura en Ajustes → Reparto y se puede cambiar en la ruta), la franja horaria de cada pedido y los minutos entre paradas. Con la hora de salida, dice a qué hora se llega a cada una. "Abrir el recorrido en Google Maps" abre la ruta entera para ver los tiempos reales.
• Etiquetas: el Intuitivo ya no tiene etiqueta propia; cada plato lleva el menú del que viene, y los platos de cada Intuitivo se agregan por pedido. La tanda arranca vacía y en la vista previa se puede sacar una etiqueta con la "×".
• El número de pedido ya no sale en planillas, etiquetas ni hojas de reparto.
• Marcar un pedido como cobrado (o volverlo a pendiente) pide confirmación.
• En Nuevo pedido, "Día de reparto" ahora se llama "Zona".`,
  },
  {
    key: '2026-10-24-stock-lotes',
    body: `Stock de períodos anteriores:
• Lo que sobra al cerrar un período ya no se pierde ni hay que pasarlo a mano: queda solo como stock, con el nombre de su período ("Keto 400 · Octubre 2") y su ciudad.
• En Nuevo pedido, debajo de "Sale del stock", aparece lo que queda de cada período para el menú elegido. Se elige cuántas con − y +, a precio normal; el pedido puede ser sólo de stock.
• La vianda dice de qué período es en el pedido y en la planilla, no se vuelve a cocinar ni a etiquetar.
• Se vende hasta un mes después de su período. En Cocina → Stock se corrige o se da de baja.`,
  },
  {
    key: '2026-10-25-informe-rutas',
    body: `Informe del período, etiquetas y rutas:
• Etiquetas: los platos se cuentan por tamaño (Keto 400 y Keto 250 por separado). En las verticales se ven el Keto 400 y los Intuitivos (con el nombre y el tamaño); el resto, con "Mostrar más". Una casilla llena la última hoja con Keto 400.
• Informe: la hoja de Pedidos sin horario, tiempo de ruta, zona ni notas; naranja = nuevo por mail, marrón = nuevo por WhatsApp. En Reparto, un renglón por bulto, la transferencia en $0, el total del día sólo en efectivo y un resumen por reparto. Sin el "$" en tamaños y cantidades.
• Rutas: las paradas se reordenan arrastrando; la card muestra la franja horaria; el mapa marca la salida y la llegada.
• Quien reparte sólo ve los montos en efectivo, y el mensaje de WhatsApp lleva la segunda línea de la dirección.`,
  },
  {
    key: '2026-10-25-cancelado-a-stock',
    body: `Pedidos cancelados ya cocinados:
• Al cancelar un pedido confirmado, listo o entregado, el diálogo ofrece "Pasar las viandas a stock".
• Lo fijo se suma al stock de su variedad; un Intuitivo queda como stock propio, con sus platos.
• Se vende desde Nuevo pedido, como el resto del stock. El Intuitivo lleva sus platos aunque no estén en el menú de la semana.
• Si se reactiva el pedido, las viandas vuelven a él (salvo que ya se hayan vendido).`,
  },
  {
    key: '2026-10-27-periodo-y-nuevos',
    body: `Pedidos y clientes:
• En Pedidos, el período está siempre arriba, al lado de "Buscar" (también en el teléfono). Al elegir uno anterior, se ven todos sus pedidos.
• "Es cliente nuevo" al crear un cliente desde Nuevo pedido y al importar pedidos: destildalo si ya compraba antes. Los contactos importados de una planilla entran como clientes de siempre, salvo que se tilde "Son clientes nuevos".`,
  },
  {
    key: '2026-10-27-halloween',
    body: `🎃 Hasta el 1 de noviembre el panel se viste de Halloween: negro, naranja y verde, con telarañas y una calabaza. Vuelve tu tema solo cuando termina. Si no lo querés, sacalo en "Aa" → Temporada.`,
  },
  {
    key: '2026-10-28-correccion-menu',
    body: `Corregir un menú ya publicado: al guardar la corrección en la semana general, llega sola a todas las ciudades (antes las ciudades seguían vendiendo la carga original). Lo que una ciudad haya personalizado a mano no se pisa.`,
  },
  {
    key: '2026-10-27-cliente-nuevo-preferencia',
    body: `Al crear un cliente desde Nuevo pedido, "Es cliente nuevo" ahora viene sin tildar. Si preferís que venga tildado, elegilo en Ajustes → Apariencia, "Al tomar pedidos": es una preferencia de cada uno.`,
  },
  {
    key: '2026-10-27-etiquetas-pdf-stock-intuitivo',
    body: `• Etiquetas: "Descargar PDF" baja la hoja en A4 exacto, lista para imprimir a tamaño real, y abajo están los pasos para que calce.
• Nuevo pedido: en pantallas anchas el formulario se abre en dos columnas, el cliente a la izquierda y el pedido a la derecha.
• Cocina: un Intuitivo de un período anterior (hasta 4 meses) se puede cargar a mano al stock, con su nombre y sus platos.`,
  },
  {
    key: '2026-10-28-planillas-y-cancelados',
    body: `• Cocina: cada planilla que sale queda anotada. Arriba se ve qué pedidos cambiaron desde la última (nuevos, cancelados, cambiados) y se puede volver a bajar cualquiera tal como salió.
• Cancelar un pedido que ya salió en la planilla avisa y deja tildado "Pasar a stock". Si se canceló sin pasarlo y estaba cocinado, en el pedido está "Pasar sus viandas a stock".
• Informe del período: los cancelados van aparte, uno por uno, diciendo si se cocinaron y si pasaron al stock.
• Pedidos: con la lista partida ("Cargar más"), el pie muestra los totales de todo el período, igual que el informe.`,
  },
  {
    key: '2026-10-28-editar-desde-lista',
    body: `Pedidos: el menú ⋯ de cada pedido tiene "Editar", que abre la ficha ya en edición.`,
  },
  {
    key: '2026-10-28-estadisticas-nuevas',
    body: `Estadísticas, renovada:
• Un carrusel de gráficos que pasa solo: ingresos por día, ventas por período, cobrado y por cobrar, clientes nuevos y recurrentes, y la mezcla de menús.
• "Lo que pasó": récords, cambios fuertes en la mezcla, lo que falta cobrar cerca del cierre, clientes de siempre que no pidieron y más.
• Análisis contable por período y ciudad, con el detalle por medio de pago y descarga en Excel. Da lo mismo que el informe del período.
• Con un rango de fechas, cada indicador se compara solo con el período anterior.`,
  },
  {
    key: '2026-10-29-nuevo-pedido-ordenado',
    body: `Nuevo pedido, ordenado:
• El formulario va en cuatro bloques: Cliente, Entrega, Pedido y Pago y origen. En pantalla ancha, quién y dónde a la izquierda; qué y cómo paga a la derecha.
• Los desplegables ya no se cortan: con dos períodos publicados se eligen con botones, y en el teléfono variedad, tamaño y unidades van uno abajo del otro.
• En la lista de Pedidos, la etiqueta NUEVO va al lado del nombre del cliente.
• Etiquetas: el PDF pide imprimirse a tamaño real.`,
  },
  {
    key: '2026-10-29-version-1',
    body: `Versión 1.0 🎉 Cerramos el primer sprint: Verdeo ya corre con el trabajo de todos los días. La etapa que sigue es de estabilización y seguridad:
• Los cambios grandes se avisan por acá antes, con día y hora, y se hacen fuera del cierre y del reparto.
• Si aparece "Algo falló de nuestro lado", mandá una captura con el número de solicitud: con eso se encuentra el error en minutos.
• Cada persona con su cuenta, sin compartir contraseñas. Y nada de datos de prueba en el sistema: para practicar, pedí un entorno de prueba.
• Antes de cancelar o borrar en lote, revisá el período y la ciudad elegidos arriba.`,
  },
  {
    key: '2026-12-18-cobros-y-planillas',
    body: `Cobros, stock y planillas:
• Por cobrar: lo de esta semana queda en Pendientes hasta que pase el día de entrega, aunque la cocina ya haya cerrado. Recién después pasa a Morosos.
• Stock disponible: al vender o cambiar algo desde Editar, la lista de arriba se actualiza sola.
• Informe del período: la hoja "Producción" es ahora la de lunes a viernes.
• Las planillas muestran, debajo del total, el stock ya cocinado de otras semanas: lo vendido y lo que queda. No suma, para que no se cocine de nuevo.`,
  },
  {
    key: '2026-12-18-cuatro-arreglos',
    body: `Arreglos en varias pantallas:
• En una notebook, el menú de la izquierda ya no tapa Nuevo pedido ni Editar.
• En el teléfono, el inicio muestra el reparto de hoy y lo que le falta.
• En la web, quien hace un pedido elige primero su ciudad: ya no aparece Buenos Aires por defecto.
• El título de la portada se lee bien.`,
  },
  {
    key: '2026-12-17-stock-al-editar',
    body: `Sumar stock a un pedido ya cargado:
• Al editar un pedido, "Agregar variedad" muestra también lo ya cocinado que queda en esa ciudad, con su período y cuántos hay.
• Funciona aunque el período esté cerrado: lo del stock no cambia lo que se cocina.`,
  },
  {
    key: '2026-12-17-cierre-por-ciudad',
    body: `Cada cocina cierra por su cuenta:
• En Cocina → Cierre de pedidos, el período se cierra sólo en la ciudad elegida arriba. Las demás siguen trabajando.
• Con "Todas las ciudades" se cierra en todas, y se ve cuáles ya cerraron.
• Si un período quedó cerrado en una ciudad que todavía lo necesita, elegí esa ciudad y tocá "Reabrir": se reabre sólo ahí.`,
  },
  {
    key: '2026-12-16-pendientes-y-morosos',
    body: `Por cobrar, reordenado:
• Abre en "Pendientes" (lo sin cobrar del período en curso, antes "En curso"). Lo de períodos cerrados está en "Morosos".
• La ciudad también se elige al lado del período, y se puede ver sólo lo que falta entregar o sólo lo entregado.
• "Exportar lista" baja un Excel con lo que estás viendo, con las columnas del pedido y del cliente que elijas.`,
  },
  {
    key: '2026-12-16-etiquetas-por-bolsa',
    body: `Intuitivos grandes y etiquetas:
• Las etiquetas verticales de un Intuitivo salen una por bolsa: hasta 6 platos, una; de 7 a 12, dos; de 13 a 18, tres. Se siguen corrigiendo con − y +.
• Un pedido con dos Intuitivos iguales ya imprime las dos etiquetas (antes salía una).
• Al cargar o editar un pedido ya no hay mínimo de platos en un Intuitivo: se puede hacer uno de 3, y se cobra lo que lleva. En el formulario público el mínimo sigue.
• "Separar en 3 menús" parte uno grande en uno por bolsa, con un toque.`,
  },
  {
    key: '2026-12-16-por-cobrar-en-curso',
    body: `Por cobrar tiene una pestaña nueva, "En curso": los pedidos sin cobrar del período actual, que todavía no son deuda. Se pueden cobrar y avisar por WhatsApp desde ahí, y pasan solos a Por cobrar cuando el período cierra.`,
  },
  {
    key: '2026-12-14-entre-periodos',
    body: `Cuando una ciudad cerró su período y el siguiente todavía no abrió, los pedidos por correo van al próximo período ya publicado, y el aviso dice cuál cerró y a cuál van. Si todavía no hay próximo, lo dice en vez de marcar cada variedad como "no está en el menú". En Nuevo pedido, un período sin variedades ofrece "Volver a cargar el menú".`,
  },
  {
    key: '2026-12-10-correo-cliente-ciudad',
    body: `Pedidos por correo: el cliente se busca en la ciudad del pedido. Si alguien con el mismo nombre, celular o correo es de otra ciudad, aparece como opción con su ciudad al lado, pero no se elige solo. La ciudad del asunto del correo también cuenta. Y vuelve el botón "Revisar".`,
  },
  {
    key: '2026-12-08-ciudades-y-contabilidad',
    body: `En Usuarios, cada persona tiene ahora "Ciudades": las que ve en el selector de la barra (pueden ser varias) y con cuál entra. Una cuenta sin ciudad ya no ve los datos de todas: ve "Sin ciudad asignada". "Estadísticas" pasa a llamarse Contabilidad y es para superusuarios. Los operadores entran al Panel de control, a lo suyo: ciudades, zonas, reparto, tags, cobros y apariencia. Y el Informe del período trae también las planillas de cocina, Conciliado y Producción.`,
  },
  {
    key: '2026-12-08-pedidos-en-modales',
    body: `"+ Nuevo pedido" se abre en una ventana encima de la lista, y "Editar" del menú ⋯ abre el pedido ya en edición, con el mapa del domicilio a la vista. Al elegir un cliente que ya pidió, el medio de pago y el origen se completan solos con los de su último pedido. "Nuevo cliente" y "Cargar otro pedido" ya no dejan la dirección del cliente anterior. El período se elige en un desplegable con los 8 más recientes. Y un correo que llegó sin pedido tiene "Crear cliente": abre el alta con los datos del correo.`,
  },
  {
    key: '2026-12-05-zonas-cortas-y-reportes',
    body: `Las zonas pueden tener un nombre corto para el equipo: en Panel de control → Zonas, tocá la zona y completá "Nombre corto" (por ejemplo "SUR" para "Neuquén Sur"). Se ve en la columna Zona de Pedidos, las hojas de ruta, Por cobrar y Clientes; los clientes siguen viendo el nombre completo. Y en Estadísticas hay una pestaña nueva, "Reportes inteligentes": elegís qué mirar (ventas, cobros, ciudades, menú), el rango y la ciudad, y la IA cuenta en limpio lo que dicen los números del sistema.`,
  },
  {
    key: '2026-12-05-mi-perfil',
    body: `"Mi perfil" está rehecho: arriba tu foto, tus roles y desde cuándo estás en Verdeo, con tus números (días, acciones del último mes, pedidos cargados, mensajes en el chat y última actividad). La seguridad quedó en orden: el correo para recuperar el acceso (con un botón para mandarte el enlace), la contraseña, las formas de entrar y las sesiones abiertas, que se pueden cerrar.`,
  },
  {
    key: '2026-12-05-fotos-y-contable',
    body: `Las fotos de perfil verticales ya no se estiran: se recortan al centro en el perfil, la barra de arriba y el chat. En Pedidos se sacó "Ocultar apellidos" de las columnas. En Estadísticas, con todas las ciudades elegidas, el análisis contable se puede agrupar por ciudad, con el subtotal de cada una.`,
  },
  {
    key: '2026-12-05-temas-hoja-lima',
    body: `Dos temas nuevos en Apariencia, con los colores del logo: "Hoja" (claro: crema, verde hoja y un toque mostaza) y "Lima" (oscuro: negro, azul noche y amarillo lima). Verano vino para quedarse: ya no es tema de temporada, es uno más para elegir todo el año. En Por cobrar se ve la ciudad de cada cliente y de qué período es la deuda, y al abrirlo cada pedido trae número, estado, viandas, dirección, zona, franja, nota y cuándo se cargó.`,
  },
  {
    key: '2026-12-05-consejos',
    body: `Consejos al pasar el mouse: en la computadora, al dejar el mouse un momento sobre una sección (el menú lateral, "Sale del stock", "Ya cocinado"), aparece al lado del búho una línea que dice de qué se trata. Se apagan desde la ayuda del búho, con "Consejos al pasar el mouse". En el teléfono, la barra de guardar de Nuevo pedido muestra los tres botones enteros: "Guardar como borrador" ya no queda apretado ni tapado por el búho.`,
  },
  {
    key: '2026-12-05-no-cobrados',
    body: `Por cobrar, renovado. Lo que se debe se ve por período, y cada período se puede mirar solo. Nuevo: "Dar de baja" saca una deuda de la lista sin decir que se cobró (pedidos de prueba, incobrables, regalos): el pedido y los totales del período no cambian, pide un motivo, queda auditado y se puede volver atrás desde "Dados de baja". Se puede dar de baja un pedido, un cliente, un período entero o todo hasta un período. Los borradores ya no cuentan como deuda, y en un pago dividido se debe sólo lo que falta. En Panel de control → Cobros: desde qué período cuenta la deuda, cuándo pasa a ser deuda, el aviso del inicio, la deuda vieja, el mensaje de WhatsApp y los motivos de baja.`,
  },
  {
    key: '2026-12-04-stock-sin-fecha',
    body: `Etiquetas: la vertical de una vianda vendida del stock sale como la de un Intuitivo, con el tamaño y el nombre de quien la compra, sin fecha de elaboración.`,
  },
  {
    key: '2026-12-04-pedidos-por-entrega',
    body: `Pedidos: con "Ordenar por entrega", la lista se carga del día de entrega más temprano al más tardío. Al bajar, los pedidos nuevos se suman abajo, y ya no aparece un día anterior arriba de todo.`,
  },
  {
    key: '2026-12-03-pedidos-scroll',
    body: `Pedidos: la lista se carga sola. Al bajar hasta el final aparecen los 30 pedidos siguientes, y así hasta el último, sin tocar "Cargar más". En "Pedidos repetidos en el período", cada cliente tiene "No volver a mostrar": esconde esa alerta y ninguna otra; si se carga otro pedido igual, vuelve a avisar.`,
  },
  {
    key: '2026-11-30-stock-en-especiales',
    body: `Cocina: la vianda del stock de una semana anterior vendida en ésta sale en "Especiales", como un Intuitivo, con el nombre de quien la compra y de qué stock es ("250 Santi Creide · Keto · stock Noviembre 4"). También en "Copiar especiales" y en la planilla de producción. Ya está cocinada: no suma a lo que hay que cocinar. Ubicar domicilios en Mendoza: ahora se reconocen las localidades de Luján (Chacras de Coria, Vistalba, Perdriel…).`,
  },
  {
    key: '2026-11-30-mover-a-otro-periodo',
    body: `Pedidos: "Mover al período anterior" pasa a ser "Mover a otro período". Abre una ventana para elegir a cuál, hacia atrás o hacia adelante, muestra el día de reparto y el total que van a quedar, y avisa si el elegido está a más de dos períodos atrás.`,
  },
  {
    key: '2026-11-30-ubicar-mendoza',
    body: `Ubicar domicilios: en ciudades con localidades vecinas (Godoy Cruz y Luján de Cuyo, en Mendoza) ya no se da por buena la misma calle en la localidad de al lado. Si el domicilio dice la localidad ("Luján", en la dirección, la ciudad o la zona), se busca ahí; si no lo dice y la calle existe en varias, queda para revisar.`,
  },
  {
    key: '2026-11-28-enlace-hoja-de-ruta',
    body: `Pedidos: en la cabecera de cada día de reparto hay un enlace a la hoja de ruta. El de hoy dice "Gestionar hoja de ruta"; el de un día pasado, "Ver hoja de ruta", y abre esa hoja directo (si fueron varias, la lista de ese día).`,
  },
  {
    key: '2026-11-28-login-imagen',
    body: `La pantalla de ingreso estrena imagen: las hojas de Verdeo.`,
  },
  {
    key: '2026-11-28-stock-con-fecha',
    body: `Etiquetas del stock con nombre: la vertical lleva el tamaño (250 Kcal), el nombre de quien la compra y, abajo, la fecha de la tanda que se imprime. Ya no dice la variedad ni el período en que se cocinó.`,
  },
  {
    key: '2026-11-28-stock-con-nombre',
    body: `Stock de semanas anteriores: la vianda que se vende del stock ahora sale en Etiquetas con el nombre de quien la compra, como un Intuitivo, y en la hoja "Reparto" va destacada con el nombre. Si la etiqueta de cuando se cocinó alcanza, se desmarca en la ficha del pedido.`,
  },
  {
    key: '2026-11-28-tags-en-planillas',
    body: `Tags en las planillas: la de producción trae una lista por tag (por ejemplo, los pedidos "Sin semillas") y la planilla de pedidos los muestra en "Pedidos" y "Reparto", al final del nombre o en una columna con casilla para marcar, según cómo esté configurado cada tag.`,
  },
  {
    key: '2026-11-28-tags',
    body: `Tags: aclaraciones en pills de color, como "Sin semillas", que se ponen a clientes o a pedidos desde sus fichas. El de un cliente marca todos sus pedidos. Se crean y se configuran en Panel de control → Tags: color, ciudades, a qué se aplican y cómo salen en las planillas.`,
  },
  {
    key: '2026-11-25-fecha-elaboracion-jueves',
    body: `Etiquetas: la fecha de elaboración arranca en el jueves del período elegido, no en hoy. Se puede cambiar a mano para una tanda, y "Cambiar el día por defecto" elige otro día o lo corre semanas. Además, Mensajes y Avisos ya no están en el menú.`,
  },
  {
    key: '2026-11-25-llenar-hoja-keto-250',
    body: `Etiquetas: "Llenar la última hoja" ahora deja elegir Keto 400 o Keto 250 para completar los lugares libres.`,
  },
  {
    key: '2026-11-23-mover-periodo-anterior',
    body: `Pedidos: si un pedido cayó en el período nuevo pero es para un reparto pendiente del anterior, en su ficha "Mover al período anterior" lo pasa (sólo un período atrás). Toma el menú, el precio y un día de reparto de ese período, y antes de mover te muestra el día y el total. Si ese período estaba cerrado, te ofrece reabrirlo.`,
  },
  {
    key: '2026-11-20-chat-cada-30-segundos',
    body: `Chat interno y bandeja de mensajes: los mensajes nuevos aparecen dentro de los 30 segundos (antes, 5) y no se consulta nada mientras Verdeo está en una pestaña escondida; al volver se pone al día enseguida. El "conectado" de un compañero se actualiza cada 2 minutos. Es para no gastar de más en el servidor.`,
  },
  {
    key: '2026-11-19-reabrir-periodo',
    body: `Cocina: si un período se cerró por error, "Reabrir período" lo vuelve a abrir y sus pedidos se pueden editar de nuevo. Lo que pasó al stock de períodos anteriores al cerrar queda allí (se corrige en Cocina → Stock); volver a cerrarlo no lo duplica.`,
  },
  {
    key: '2026-11-18-zona-auto-fechas-especiales',
    body: `Valle y Mendoza: en Nuevo pedido, la Zona se completa sola con la zona del domicilio, y así sale en la lista y en el Excel; también en los pedidos importados. Si escribís otra, gana la tuya (se cambia por ciudad en Panel de control → Reparto). En Pedidos, la columna "Editar fechas" (desde "Columnas") cambia la fecha de reparto desde la lista, de a uno o varios tildados juntos. En Cocina, "Copiar especiales" los copia para WhatsApp sin espacios adelante de cada plato. En el informe del período, el nombre de un especial va en negrita y cursiva.`,
  },
  {
    key: '2026-11-18-zona-del-domicilio',
    body: `Pedidos: la columna Zona muestra la zona del domicilio del cliente (Neuquén Centro, Plottier, Cipolletti…) cuando el pedido no tiene una zona escrita. Antes salía "—" en los pedidos de Valle. Lo mismo en la planilla del período, el Excel, los mensajes y las etiquetas por zona. Si en el pedido se escribe una zona, esa sigue mandando.`,
  },
  {
    key: '2026-11-17-fechas-dd-mm',
    body: `Las fechas se escriben y se leen siempre como acá: DD/MM/AAAA y la hora en 24 horas (22/11/2026 09:57), sin importar el idioma de la computadora. Antes, en una computadora en inglés, los campos de fecha mostraban el mes primero y la hora con AM/PM. Al lado de cada fecha, el botón del calendario sigue abriendo el calendario para elegirla con el mouse.`,
  },
  {
    key: '2026-11-17-borradores-intuitivo-telefono',
    body: `Los borradores ya no suman en las viandas de cada reparto: cuentan recién al confirmarse, igual que en Cocina. El Menú especial (Intuitivo) ya no tiene máximo de platos. Y al importar emails, si el mail no trae el celular en su lugar, se toma el teléfono que el cliente haya escrito en cualquier parte del mensaje. En los emails, "Vegan" se toma como Real y "Vegetariano" ya no: va como Vegetariano.`,
  },
  {
    key: '2026-11-17-pago-dividido-y-borrar-varios',
    body: `Pago dividido: un pedido se puede pagar parte en efectivo y parte por transferencia. Se elige "Dividido" en el medio de pago, al cargarlo o desde la lista, y se escribe cuánto va en efectivo: el resto va por transferencia. En la columna Cobrado cada parte tiene su tilde, y el pedido queda cobrado cuando están las dos. Quien reparte cobra sólo la parte en efectivo. Además, ahora se pueden borrar varios pedidos de una vez: se tildan en la lista y se eliminan juntos, con un solo motivo.`,
  },
  {
    key: '2026-11-16-fechas-por-ciudad',
    body: `Fechas por ciudad: al editar la semana de una ciudad ya se pueden cambiar su apertura, su parcial de cocina y su cierre, y valen sólo para esa ciudad. Las demás siguen con las de la semana. Cuando una ciudad tiene fechas distintas, se avisa arriba del formulario, y en la semana general se ve qué ciudades las tienen. El calendario muestra el parcial y el cierre de cada ciudad.`,
  },
  {
    key: '2026-11-15-planilla-de-reparto',
    body: `Planilla de reparto (hoja "Reparto" del Excel del período): el nombre del cliente y la porción salen centrados, y el nombre de un menú especial va en negrita. Ya no está la columna Barrio; en su lugar, antes de Zona, hay una columna "Notas de horario" en blanco para anotar a mano.`,
  },
  {
    key: '2026-11-14-stock-y-produccion',
    body: `Stock y producción: lo enviado a stock ya no desaparece de la planilla de producción, porque se cocina igual, y venderlo después no cambia los números. Al cerrar un período, su planilla queda congelada como estaba; reabrirlo la recalcula. En Nuevo pedido, "Sale del stock" cuenta también lo enviado a stock y lo de períodos anteriores. En Pedidos → Stock disponible se puede quitar un artículo: se da de baja lo que queda y queda en el historial.`,
  },
  {
    key: '2026-11-11-valle-por-localidad',
    body: `Ubicar direcciones en Valle: si la dirección, la segunda línea o la zona dicen la localidad ("Plottier", "Roca"), se busca sólo ahí. Las direcciones de Plottier y General Roca ya no quedan tapadas por las de Neuquén capital. Si no dice la localidad, se ofrecen las opciones de cada una para elegir.`,
  },
  {
    key: '2026-11-11-seguimiento-correo',
    body: `Estado del sistema: el correo entrante muestra si el script de Gmail está al día, con errores o sin señal, sus últimas corridas y qué hacer en cada caso. Si deja de andar, aparece un aviso en el tablero. El script ahora también toma los pedidos que Gmail junta en una misma conversación.`,
  },
  {
    key: '2026-11-10-franja-del-ultimo-pedido',
    body: `Cargar pedido: al elegir el cliente, la franja horaria se completa con la de su último pedido, igual que la zona. Se guardaba, pero el pedido siguiente la mostraba vacía.`,
  },
  {
    key: '2026-11-10-vegan-es-real',
    body: `Pedidos por correo: los que dicen «Vegan» se toman como Real, igual que «Vegetariano». «Paleo & Keto» se sigue tomando como Keto. El pedido avisa cómo lo tomó.`,
  },
  {
    key: '2026-11-10-busqueda-limitada-a-la-ciudad',
    body: `Ubicar direcciones: el buscador ya no ofrece la misma calle en todo el país, sólo lugares de la ciudad elegida. Valle busca en Plottier, Neuquén, Cipolletti, Fernández Oro, General Roca, Villa Regina y Allen; la lista se cambia en Panel de control → Direcciones. En el celular, la lista de resultados ya no corre la pantalla de costado.`,
  },
  {
    key: '2026-11-10-fecha-abre-calendario',
    body: `Barra de arriba: tocando la fecha y la hora se abre el Calendario. El reloj ya no muestra los segundos, y las cajas de la hora y del clima tienen la misma altura que el resto de la barra.`,
  },
  {
    key: '2026-11-10-ficha-cliente-pestanas',
    body: `Clientes: la ficha se ordenó en pestañas (Resumen, Pedidos, Domicilios, Contactos y Datos). Arriba están WhatsApp, Llamar y Nuevo pedido, y los números del cliente: gastado, último pedido, frecuencia y deuda. Las notas se editan en el Resumen, y en Datos está el historial de cambios. En el teléfono la ficha ocupa toda la pantalla.`,
  },
  {
    key: '2026-11-09-estados-simplificados',
    body: `Pedidos: sale el estado Listo. Ahora un pedido pasa de Confirmado a Entregado, y los que estaban en Listo volvieron a Confirmado. Hojas de ruta: ya no hay borrador ni publicada. Toda hoja se puede editar, borrar y pasar por enlace desde que se crea, y cada cambio se guarda en el momento.`,
  },
  {
    key: '2026-11-09-ubicar-direcciones',
    body: `Ubicar direcciones: si la dirección nombra la zona ("Neuquen 1466, General Roca"), se usa sola y el domicilio queda en la ficha del cliente. Si no, se elige la zona ahí mismo, en vez de tener que ir al cliente. Al registrar un pedido sin ubicar se ofrece ubicarlo en la misma ventana, los lugares encontrados se ven en el mapa, y la ficha del cliente muestra las direcciones de pedidos que no estaban guardadas.`,
  },
  {
    key: '2026-11-09-periodo-recordado-sumar-pedidos',
    body: `Períodos: el que se elige en Pedidos, Cocina o Etiquetas ahora queda al cambiar de pantalla, y si no es el corriente arriba lo avisa, con un botón para volver. Hojas de ruta: un pedido que se saca de una hoja vuelve a aparecer en "Sumar pedidos".`,
  },
  {
    key: '2026-11-09-cocina-especiales',
    body: `Cocina: el bloque de Intuitivos ahora se llama "Especiales" y sale como lo usa cocina: tamaño y cliente de título ("400 Armando Arce"), un plato por renglón y un renglón en blanco antes del siguiente. Ya no lleva número.`,
  },
  {
    key: '2026-11-07-mapa-al-cargar',
    body: `Mapa: al guardar un domicilio nuevo (en el alta del cliente o en su ficha) se busca solo en el mapa, y en la ficha aparecen los lugares encontrados para confirmar; ya no hace falta tocar "Actualizar ubicación". Y en Nuevo pedido, si el domicilio del cliente ya está ubicado, se ve en un mapa chico debajo de la dirección.`,
  },
  {
    key: '2026-11-07-pedidos-totales-por-dia',
    body: `Pedidos: con "Ordenar por entrega", cada fecha termina con un renglón con el total del día y el total en efectivo. Los cancelados no suman.`,
  },
  {
    key: '2026-11-07-planillas-zona',
    body: `Planillas: la columna Zona de la hoja "Reparto" (Informe del período) y de "Exportar Excel" salía vacía. Ahora muestra la "Zona" que escriben al cargar el pedido (y, si no tiene, la del domicilio), igual que la columna Zona de Pedidos.`,
  },
  {
    key: '2026-11-07-pedido-zona-recordada',
    body: `Nuevo pedido: la "Zona" que escriben a mano (Palermo, Recoleta, Centro…) ahora se completa sola al elegir un cliente que ya pidió, con la de su último pedido. Funciona en todas las ciudades y se puede cambiar. "Repetir lo de la última vez" también copia la zona y la franja horaria.`,
  },
  {
    key: '2026-11-07-clientes-orden-filtros-columnas',
    body: `Clientes: ahora se pueden ordenar por nombre, último pedido, más pedidos, más gastado o alta, y filtrar por zona, nuevos, con deuda, sin ubicar y los que no piden hace semanas. Cada cliente muestra su zona y cuánto hace de su último pedido. Y hay vista Columnas: una tabla con pedidos, gastado y deuda de cada uno, con totales al pie; doble clic abre la ficha al costado.`,
  },
  {
    key: '2026-11-07-clientes-lista-completa',
    body: `Clientes: arriba dice el total del padrón y la lista se carga sola al bajar, sin tope de 100. En la ficha, el teléfono y el WhatsApp del mismo número van en una sola tarjeta, con un enlace para abrir el chat.`,
  },
  {
    key: '2026-11-07-busqueda-sin-tildes',
    body: `Las búsquedas no dependen de las tildes: "Nunez" encuentra a "Núñez" y "Jose" a "José", en clientes, pedidos, el chat y los usuarios. El importador de clientes ya reconocía las zonas con o sin tilde ("Neuquen Centro" y "Neuquén Centro" son la misma).`,
  },
  {
    key: '2026-11-06-correos-en-el-telefono',
    body: `Pedidos por correo, más cómodo en el teléfono: Revisar, Aprobar y Borrar en una fila debajo de cada correo, y el tipo y la ciudad en un renglón. La lista se pliega tocando su título. En una consulta, Hera explica en su globo qué es, en vez del párrafo fijo, y el búho ya no tapa "Cerrar".`,
  },
  {
    key: '2026-11-06-renombrar-zonas',
    body: `Ciudades y zonas se pueden renombrar desde Panel de control → Zonas geográficas: "Renombrar" en la tarjeta de la ciudad, y "Nombre" en los datos de cada zona. Cambia sólo el nombre que se ve; los números de pedido y los enlaces quedan como estaban.`,
  },
  {
    key: '2026-11-06-pulido-de-pantallas',
    body: `Pantallas más prolijas y fáciles de tocar: los textos grises se leen mejor; en el teléfono, los selectores de Ciudad y Estado, el avatar y los botones son más grandes, y el búho ya no tapa el final de las listas. En Cocina, "Cerrar período" se distingue del resto. El detalle de un pedido ocupa menos lugar arriba, y Estadísticas con uno o dos días muestra los números en vez de un gráfico vacío. La fecha de la barra dice "6 de noviembre" y no "6 De Noviembre".`,
  },
  {
    key: '2026-11-06-pedidos-por-correo',
    body: `Pedidos por correo: cada uno muestra su ciudad y la lista respeta la ciudad elegida arriba. Los pedidos tienen "Aprobar" directo y "Borrar", y los que llegaron dos veces se marcan como repetidos. En las consultas, Hera arma la respuesta para mandarla por WhatsApp o por email.`,
  },
  {
    key: '2026-11-05-importar-por-operacion',
    body: `Importar contactos: ahora se puede elegir la operación entera, y cada domicilio va a la zona de su localidad. Los celulares con dígitos de más o de menos se cargan igual y quedan marcados para revisar. Y en Rutas, una hoja puede juntar varias zonas que salen en el mismo reparto, como Neuquén y Plottier.`,
  },
  {
    key: '2026-11-05-clientes-archivados',
    body: `Los clientes archivados ya no aparecen en la lista de Clientes ni en los buscadores. Si un teléfono "ya es de otro cliente" y no lo encontrás, puede estar archivado: pedile a quien administra que lo reactive.`,
  },
  {
    key: '2026-11-05-hojas-y-domicilios',
    body: `Las hojas de ruta se pueden editar también después de publicarlas: "Sumar pedidos" agrega los del día que no están en ninguna hoja, "Sacar" quita una parada sin tocar el pedido, y el orden manual funciona en cualquier hoja. Además, los domicilios de un cliente ahora se pueden eliminar desde su ficha.`,
  },
  {
    key: '2026-11-05-importar-repetidos',
    body: `Importar contactos: los que vienen sin teléfono ni correo ahora se reconocen por nombre y dirección. Si la misma persona está varias veces en la planilla se marca "Repetido", y si ya estaba cargada, "Ya existe": ninguno de los dos se crea de nuevo.`,
  },
  {
    key: '2026-11-03-historial-hera',
    body: `En Hera IA ahora queda tu historial: podés retomar una conversación cuando quieras o borrarla. Tu historial lo ves sólo vos.`,
  },
  {
    key: '2026-11-03-pedido-y-reparto',
    body: `Estadísticas ahora muestra el análisis contable por día de reparto: efectivo a rendir, transferencias cobradas y pendientes. En cada pedido, el medio de pago y si está cobrado quedan junto a los ítems, el historial pasa al pie, y Hera puede proponerte otras versiones del mensaje de confirmación.`,
  },
  {
    key: '2026-11-02-hera',
    body: `Nuestra asistente ahora se llama Hera, y el Workbench de IA pasa a ser Hera IA. Saluda cada tanto desde su rincón y cambia de cara mientras te ayuda. Además, la sombra de la sección activa ahora marca siempre la tarjeta completa.`,
  },
  {
    key: '2026-11-02-barra-y-secciones',
    body: `Barra más clara: logo, íconos y avatares más grandes, y un botón "Apariencia" en lugar de "Aa". La sección en la que estás trabajando ahora se resalta con una sombra suave.`,
  },
  {
    key: '2026-11-02-nuevo-por-periodo',
    body: `Cliente "NUEVO", sólo en su período: sale como nuevo en el período en que entró y en el siguiente deja de serlo. La columna "¿Es nuevo?" de Pedidos ahora es un tilde: se marca o desmarca al toque, sin confirmar.`,
  },
  {
    key: '2026-11-02-orden-manual-ruta',
    body: `Hojas de ruta: con "Establecer orden manualmente" tocás los puntos del mapa en el orden del recorrido. En la computadora, el selector de ruta pasó arriba y el mapa se ve mucho más grande.`,
  },
  {
    key: '2026-11-02-buho-consulta',
    body: `Búho: ahora le podés preguntar directo desde el cuadro de arriba, sin elegir un modo. También sabe cuánto efectivo hay que rendir del reparto de hoy, en la ciudad elegida.`,
  },
  {
    key: '2026-11-02-menus',
    body: `Lo que se cuenta ahora se llama por su nombre: stock, pedidos y planillas dicen "menús" (1 menú = 5 viandas).`,
  },
  {
    key: '2026-11-02-sin-pago',
    body: `Nuevo medio de pago "Sin pago", para pruebas, regalos o compensaciones. El pedido da $0, pide un motivo y no aparece en Por cobrar ni tiene tilde de Cobrado. Se cocina y se entrega como cualquier otro.`,
  },
  {
    key: '2026-11-02-mensaje-repartidor',
    body: `Repartos:
• "Copiar para el repartidor": cada parada dice qué hacer con el pago. Las que no se cobran dicen "No cobrar".
• El mensaje ya no dice "nuevo" y lleva el barrio al lado de la dirección.
• La hoja Reparto del informe del período tiene columna Barrio.`,
  },
  {
    key: '2026-11-02-ordenar-por-entrega',
    body: `Pedidos: nuevo tilde "Ordenar por entrega". Separa la lista con un renglón por cada fecha de entrega y sus pedidos abajo. Se puede seguir ordenando por columna, adentro de cada fecha.`,
  },
  {
    key: '2026-11-02-importador-correos',
    body: `Importar pedidos de los correos, corregido:
• Cada pedido tiene su ciudad: se sugiere la que dice el correo y se puede cambiar. Si no se sabe, se elige ahí mismo, también con "Todas las ciudades" arriba.
• Los menús del formulario se reconocen: "Vegetariano" se toma como Real, "Paleo & Keto" como Keto y "Antiage & Detox" como Anti-Age. Cada pedido avisa cómo lo tomó.
• Si falta algo para importar (ciudad, variedad, medio de pago), el botón lo dice en vez de no hacer nada.
• Varios correos pegados de corrido, sin encabezado de reenvío, ya no se juntan en un solo pedido.`,
  },
  {
    key: '2026-11-01-tema-verano',
    body: `☀️ Llegó el verano: hasta el 28 de febrero el panel se viste claro, celeste arriba y blanco abajo, con letras negras, íconos verdes y un brillo naranja al pasar el mouse. Si no lo querés, sacalo en "Aa" → Temporada.
🎃 Halloween se despide, pero sus colores se quedan: elegí el tema "Calabaza" en Apariencia (sin telarañas ni calabaza). "Verano" también queda como tema para todo el año.`,
  },
  {
    key: '2026-11-01-orden-250-400',
    body: `Nuevo orden en todas las planillas, etiquetas e informes: dentro de cada menú va primero el 250 y abajo el 400 (Keto 250, Keto 400, Anti-Age 250, Anti-Age 400…). El orden de los menús no cambia.`,
  },
  {
    key: '2026-11-01-cierre-sin-atajos',
    body: `Cocina → Cierre de pedidos queda más simple:
• Se sacaron "Imprimir", "Copiar para WhatsApp" y el atajo a Etiquetas. Las etiquetas siguen en su lugar del menú.
• Ya no se elige reparto: la planilla de producción es siempre la de todos los repartos del período.
• El período y los botones van en un solo renglón.`,
  },
  {
    key: '2026-11-01-columna-zona',
    body: `En Pedidos, la columna "Zona" ya muestra la zona que se escribe en el pedido. Antes salía un guión aunque el pedido la tuviera cargada.`,
  },
  {
    key: '2026-10-31-cocina-stock',
    body: `Cocina más tranquila:
• Los pedidos cancelados ya no aparecen en el aviso de "cambiaron N pedidos": no se cocinan y asustaban.
• La tarjeta de Stock viene plegada. Cerrada muestra cuánto hay para cocinar de más y cuántas viandas de períodos anteriores.
• Un lote que quedó en 0 por un toque de más ya no desaparece: está en "En 0 o dados de baja", con su + para devolverlo.`,
  },
  {
    key: '2026-10-31-enviar-a-stock',
    body: `En "Cambiar cliente" ahora también está "Enviar a stock": el pedido se cancela y sus viandas quedan en Stock disponible para venderlas a otro cliente.
• Pide confirmarlo. Si el pedido figura como cobrado, lo pide dos veces.
• Sólo para pedidos confirmados.`,
  },
  {
    key: '2026-10-31-cambiar-cliente',
    body: `Nuevo en la ficha del pedido: "Cambiar cliente". Un pedido cargado a nombre de otro (un "nn", el stock) pasa al cliente real sin cancelarlo ni cargarlo de nuevo.
• Buscás al cliente o lo creás ahí mismo, y elegís en cuál de sus domicilios se entrega.
• Conserva platos, período, precio, forma de pago y cobro. En el historial queda cómo estaba.`,
  },
  {
    key: '2026-10-31-movimiento-portada',
    body: `La portada pública ahora se mueve: el scroll con la rueda es más suave, los enlaces del menú deslizan hasta cada sección y las secciones aparecen a medida que se baja.
• En el teléfono el scroll sigue siendo el de siempre.
• Quien tiene activado "reducir movimiento" en su equipo ve la página quieta, como antes.`,
  },
  {
    key: '2026-10-30-buho-workbench',
    body: `El búho se mudó al Workbench de IA, ahora para todos los que tienen permiso de IA.
• Pegá el mensaje de un cliente en un cuadro grande y el búho lo analiza, arma la respuesta o la ficha del pedido. Cada respuesta se copia con un clic.
• Con un clic arma el análisis del período, los pendientes antes del cierre, las tendencias, los cobros, el stock y el texto del menú, con los datos del sistema.
• Preguntale lo que quieras sobre la operación, o cómo se hace algo.
• Al búho no le llegan nombres, teléfonos ni domicilios de clientes. El búho de la Ayuda sigue en su lugar, abajo a la derecha.`,
  },
  {
    key: '2026-10-30-stock-en-pedidos',
    body: `Stock disponible en Pedidos: arriba de la lista se ve lo que hay para vender ya cocinado en la ciudad elegida, sin ir a Cocina.
• Del período y de períodos anteriores, con su vencimiento. Lo que vence en tres días o menos aparece primero y resaltado.
• "Vender" abre Nuevo pedido con esa variedad ya elegida del stock: sólo falta el cliente y la entrega.
• Se abre y se cierra tocándolo, y recuerda cómo lo dejaste.`,
  },
  {
    key: '2026-10-30-selector-vista',
    body: `En el teléfono, el selector "Tarjetas / Columnas" de las listas ahora son dos íconos: los cuadritos muestran tarjetas y la grilla, columnas. El elegido queda resaltado.`,
  },
  {
    key: '2026-10-30-stock-por-ciudad',
    body: `Stock por ciudad: el "Stock para el cierre" de Cocina ahora es de cada ciudad. Lo que se carga en una ya no aparece, no se cocina ni se vende en las otras.
• Para cargar o dar de baja, elegí la ciudad arriba. Con "Todas las ciudades" se ve la suma.
• "Sale del stock" vende sólo del stock de la ciudad del pedido.
• Al cerrar el período, el stock de cada ciudad pasa a un lote de esa ciudad.
• Lo que ya estaba cargado se asignó a la ciudad que más vendió esa variedad: revisalo en Cocina por si hay que moverlo.`,
  },
  {
    key: '2026-10-29-ajuste-impresora',
    body: `Etiquetas:
• Nuevo "Ajuste de la impresora": imprimís una hoja de prueba con los 24 recuadros, la ponés a contraluz sobre una de etiquetas y corregís en milímetros cuánto mover o estirar la hoja. Queda guardado en esa compu.
• Los nombres de plato muy largos van en tres renglones, con letra legible, en vez de achicarse hasta no leerse.`,
  },
  {
    key: '2026-10-29-pantalla-ancha',
    body: `En monitores anchos, las tablas y los formularios del panel ahora usan todo el ancho de la pantalla, en vez de quedar en una franja al medio.`,
  },
];
