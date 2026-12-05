# No cobrados: auditoría y reforma (2026-12-05)

Pedido: "me dicen que aparecen no cobrados de períodos de prueba. Necesitamos un sistema útil, que me
permita manejar los no cobrados según períodos, borrar los de períodos anteriores sin modificar
balances, etc. Una parte será la actualización del sistema actual; la otra, la parametrización en el
panel de control de lo que lo requiera."

Estado: **plan**. Nada implementado todavía.

## 1. Cómo funciona hoy

"No cobrado" no es un registro: es una consulta sobre los pedidos. Hoy hay **cuatro** consultas que
lo calculan, cada una con su criterio:

| Dónde                                                                                | Qué cuenta                                                                                                    |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Por cobrar (`/app/por-cobrar`, `listReceivables`)                                    | Períodos **cerrados**, sin cancelados, sin cobrar (`paid_at` vacío), con monto > 0, **sin** el cliente Stock. |
| Deuda en Clientes (`browseCustomers.debtMinor`, columna "Deuda", filtro "Con deuda") | Igual, pero **con** el cliente Stock.                                                                         |
| Ficha del cliente ("Debe $ X en N pedidos")                                          | `listReceivables` con `customerId`.                                                                           |
| Alerta del inicio (`stats-events`, "N pedidos de X siguen sin cobrar")               | Sólo el período en curso, a 2 días del cierre o después, **sin efectivo**.                                    |
| Asistente (`porCobrar`) y Excel del cierre (hoja de deudores)                        | `listReceivables`.                                                                                            |

Qué se puede hacer con un no cobrado: tildarlo cobrado (en Pedidos, en Por cobrar o "Cobrar todo"),
o avisar por WhatsApp. **Nada más.** No hay forma de sacar una deuda de la lista sin decir que se
cobró.

## 2. Hallazgos

1. **Los períodos de prueba cuentan como deuda.** No hay fecha de corte: cualquier período cerrado,
   desde el primero, entra en Por cobrar y en la deuda de cada cliente. Los pedidos de prueba que se
   cargaron antes de salir a producción (29-oct) nunca se tildaron cobrados, así que figuran como
   deuda real.
2. **La única salida es mentir.** Para sacar un pedido de prueba de la lista hay que tildarlo
   "cobrado". Eso sí cambia los balances: el pedido pasa a sumar en lo cobrado del período, en el
   cobro por medio de pago y en la caja del reparto. Borrarlo también los cambia (deja de sumar en
   ventas). Por eso hace falta una tercera salida: **dar de baja la deuda** sin tocar el pedido.
3. **Los borradores cuentan como deuda.** La condición es "no cancelado", así que un pedido que quedó
   en borrador en un período cerrado (nunca se confirmó, nunca se cocinó ni se entregó) figura como
   deuda.
4. **Criterios distintos según la pantalla.** La deuda de Clientes incluye al cliente Stock y Por
   cobrar no; la alerta del inicio excluye el efectivo y Por cobrar no. El mismo cliente puede deber
   una cosa en su fila y otra en Por cobrar.
5. **Pagos divididos.** Con un pago partido (parte efectivo, parte transferencia), si una parte está
   cobrada y la otra no, Por cobrar muestra el **total** del pedido como deuda, no lo que falta.
6. **No se puede mirar por período.** Por cobrar mezcla todos los períodos; no hay filtro, ni total
   por período, ni forma de actuar sobre un período entero.
7. **Lo fijo en el código.** La ventana de la alerta (2 días antes del cierre), "pasa a deuda al
   cerrar el período", y qué estados cuentan, son constantes.

## 3. La reforma

### 3.1 Una sola definición de "no cobrado"

Un pedido es **deuda** si:

- es de un período cerrado (o, según el parámetro 4.2, pasaron N días de la entrega);
- está **confirmado, listo o entregado** (no borrador, no cancelado);
- no es del cliente Stock;
- tiene monto > 0 y no está cobrado;
- su período es **posterior a la fecha de corte** (4.1);
- **no está dado de baja** (3.2).

Lo que se debe es el total menos las partes ya cobradas (pagos divididos).

Se arma una sola vez (`receivableCondition` en la base) y la usan Por cobrar, la deuda de Clientes,
la ficha, la alerta del inicio, el asistente y el Excel del cierre. La alerta del inicio sigue
mirando sólo el período en curso, con su propia ventana.

### 3.2 Dar de baja una deuda (sin tocar balances)

Tabla nueva `receivable_writeoffs`: `order_id` (único), `reason` (de la lista de 4.4), `note`,
`created_by`, `created_at`.

- **No toca el pedido**: ni `paid_at`, ni el total, ni el medio de pago. Las ventas, lo cobrado, la
  caja del reparto y los informes del período quedan exactamente igual. Sólo deja de figurar como
  deuda.
- **Se puede deshacer** ("Volver a Por cobrar"): se borra la fila. Alta y baja quedan en la auditoría,
  con quién y por qué (`receivable.written_off`, `receivable.restored`).
- Si después el cliente paga, se tilda cobrado como siempre; la baja queda como historia.
- Permiso: `payments.write_off` (nuevo; lo trae el superadmin). Ver y cobrar, como hoy.

Formas de darla de baja:

- Un pedido, desde Por cobrar o desde la ficha del pedido.
- Todo lo de un cliente.
- **Todo lo de un período** (y ciudad): "Dar de baja lo no cobrado de Octubre 2" — el caso de los
  períodos de prueba. Confirma con la cantidad de pedidos, clientes y el monto, y pide el motivo.
- **Todo lo anterior a un período**: "Dar de baja todo lo no cobrado hasta Octubre 4".

### 3.3 Por cobrar, por períodos

- Arriba, un resumen por período: "Noviembre 3 · Córdoba · 12 pedidos · 9 clientes · $ 540.000",
  del más reciente al más viejo, con su acción "Dar de baja lo de este período".
- Filtro de período (todos, o uno) y de ciudad (la de arriba, como siempre).
- La lista por cliente como hoy (monto o antigüedad), con el período en cada pedido.
- Pestaña **"Dados de baja"**: qué se dio de baja, cuándo, quién y por qué; "Volver a Por cobrar".
- El total general aclara qué incluye ("desde Noviembre 1", si hay fecha de corte).

### 3.4 Arreglos menores

- Los borradores dejan de ser deuda (hallazgo 3). Si un borrador de un período cerrado es real, hay
  que confirmarlo.
- La deuda de Clientes sale de la misma condición (hallazgo 4).
- Pagos divididos: se debe lo que falta (hallazgo 5).

## 4. Panel de control → Cobros (`/app/ajustes/cobros`)

Una pantalla nueva, por ciudad (con "igual para todas"), al lado de "Medios de pago". Cada parámetro
con su valor actual como valor por defecto, así que guardar la pantalla sin tocar nada no cambia
nada.

1. **Contar la deuda desde**: un período (o ninguno = desde siempre). Lo anterior no se muestra como
   deuda, sin dar de baja nada. Es la forma rápida de sacar los períodos de prueba; la baja (3.2) es
   la forma precisa, con motivo y por pedido.
2. **Cuándo un pedido pasa a ser deuda**: al cerrar el período (hoy), o N días después de la
   entrega.
3. **Avisar en el inicio**: cuántos días antes del cierre (hoy 2), y si el efectivo cuenta (hoy no).
4. **Motivos de baja**: la lista que se elige al dar de baja. Arranca con "Período de prueba",
   "Incobrable", "Condonado / regalo", "Cobrado por fuera del sistema" y "Error de carga". Se
   agregan, renombran y desactivan (no se borran: las bajas viejas los nombran).
5. **Deuda vieja**: a partir de cuántas semanas una deuda se marca en rojo en Por cobrar (por ejemplo
   6). Sólo la marca; no da de baja nada sola.
6. **Mensaje de WhatsApp**: el texto del recordatorio, con `{nombre}`, `{detalle}` y `{total}`. Hoy
   está fijo en el código.

Guarda en `site_receivable_settings` (una fila por ciudad, como `site_delivery_settings`) y
`receivable_writeoff_reasons`.

## 5. Fases

1. **Migración** (commit propio): `receivable_writeoffs`, `receivable_writeoff_reasons` (con los cinco
   motivos), `site_receivable_settings`, el permiso `payments.write_off` para el superadmin.
2. **Una definición** (3.1, 3.4) usada en todas partes, con tests de cada caso: prueba antes del
   corte, borrador, Stock, cancelado, pago dividido, dado de baja.
3. **Dar de baja** (3.2): API por pedido, cliente, período y "hasta un período"; con vista previa
   (cuántos, cuánto) antes de confirmar; auditoría; volver atrás.
4. **Por cobrar por períodos** (3.3) y la pestaña "Dados de baja".
5. **Panel de control → Cobros** (4).
6. Ayuda, novedades y BACKLOG.

Los pedidos de prueba que hoy figuran se resuelven después de la fase 3: con "Dar de baja todo lo no
cobrado hasta [último período de prueba]", motivo "Período de prueba". O, sin esperar a las bajas,
con la fecha de corte de la fase 5.

## 6. A decidir

- **La baja, ¿para todos?** Propuesta: sí, es un dato del pedido (a diferencia de "No volver a
  mostrar" de los repetidos, que es por persona).
- **Fecha de corte y baja: ¿las dos?** Propuesta: sí. La fecha de corte es de un clic y no deja
  rastro por pedido; la baja es precisa y auditada. Si se prefiere una sola, la baja.
- **¿Quién da de baja?** Propuesta: permiso nuevo, sólo superadmin. Cobrar sigue igual.
- **Los borradores de períodos cerrados**: propuesta, dejan de ser deuda. ¿Hay algún caso en que un
  borrador viejo sí se entregó y se debe?
