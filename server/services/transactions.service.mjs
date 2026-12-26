import crypto from 'node:crypto';
import { runInTransaction } from '../db.mjs';
import {
  optionalString,
  requireString,
  validateEmailAddress,
  validateNumberRange,
  validateOptionalPhone,
  ValidationError,
} from '../validation.mjs';

const MAX_ORDER_ITEMS = 50;
const MAX_QTY_PER_VARIANT = 999;
const MAX_MONETARY_AMOUNT = 9999999999.99;

function computeWholesaleDiscountPct(totalQty) {
  if (totalQty >= 100) return 30;
  if (totalQty >= 30) return 25;
  if (totalQty >= 10) return 15;
  return 0;
}

function generateOrderNumber() {
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `PF-${ymd}-${rand}`;
}

function mapTransactionRow(row, rawItems = []) {
  const items = rawItems.map((i) => ({
    id: i.id,
    productoId: i.producto_id,
    varianteId: i.variante_id,
    productoCodigo: i.producto_codigo || null,
    varianteCodigo: i.variante_codigo || null,
    productoImagen: i.producto_imagen || null,
    productoNombre: i.producto_nombre,
    varianteLabel: i.variante_label,
    cantidad: i.cantidad,
    precioUnitario: Number(i.precio_unitario),
    subtotal: Number(i.subtotal),
    stockActual: i.stock_actual !== null ? Number(i.stock_actual) : null,
  }));

  return {
    id: row.id,
    numeroPedido: row.numero_pedido,
    usuarioId: row.usuario_id,
    usuarioNombre: row.usuario_nombre,
    clienteNombre: row.cliente_nombre,
    clienteEmail: row.cliente_email,
    clienteTelefono: row.cliente_telefono || '',
    metodoPagoId: row.metodo_pago_id,
    metodoPagoCodigo: row.metodo_pago_codigo,
    metodoPagoNombre: row.metodo_pago_nombre,
    estadoId: row.estado_id,
    estadoCodigo: row.estado_codigo,
    estadoNombre: row.estado_nombre,
    estadoColor: row.estado_color,
    designStatus: row.design_status,
    nota: row.nota,
    subtotal: Number(row.subtotal),
    descuentoMayoristaPct: Number(row.descuento_mayorista_pct),
    descuentoMayoristaMonto: Number(row.descuento_mayorista_monto),
    descuentoPagoPct: Number(row.descuento_pago_pct),
    descuentoPagoMonto: Number(row.descuento_pago_monto),
    total: Number(row.total),
    stockConfirmado: Boolean(row.stock_confirmado),
    revertido: Boolean(row.revertido),
    revertidoAt: row.revertido_at,
    revertidoMotivo: row.revertido_motivo,
    revertidoPorNombre: row.revertido_por_nombre,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items,
  };
}

async function getTransactionById(db, orderId) {
  const [row, rawItems] = await Promise.all([
    db.get(
      `SELECT p.*, mp.nombre AS metodo_pago_nombre, mp.codigo AS metodo_pago_codigo,
              ep.nombre AS estado_nombre, ep.codigo AS estado_codigo, ep.color AS estado_color,
              u.nombre AS usuario_nombre, rev.nombre AS revertido_por_nombre
       FROM pedidos p
       INNER JOIN metodos_pago mp ON mp.id = p.metodo_pago_id
       INNER JOIN estados_pedido ep ON ep.id = p.estado_id
       LEFT JOIN usuarios u ON u.id = p.usuario_id
       LEFT JOIN usuarios rev ON rev.id = p.revertido_por_usuario_id
       WHERE p.id = ?`,
      [orderId],
    ),
    db.all(
      `SELECT pi.id, pi.pedido_id, pi.producto_id, pi.variante_id, pi.producto_nombre, pi.variante_label,
              pi.cantidad, pi.precio_unitario, pi.subtotal, pv.stock AS stock_actual,
              pv.codigo AS variante_codigo, pr.codigo AS producto_codigo, pr.imagen AS producto_imagen
       FROM pedido_items pi
       LEFT JOIN producto_variantes pv ON pv.id = pi.variante_id
       LEFT JOIN productos pr ON pr.id = pi.producto_id
       WHERE pi.pedido_id = ?
       ORDER BY pi.id ASC`,
      [orderId],
    ),
  ]);

  if (!row) return null;
  return mapTransactionRow(row, rawItems);
}

export async function listTransactions(db, { onlyUserId = null, statusCode = '' } = {}) {
  const where = [];
  const params = [];

  if (onlyUserId !== null && onlyUserId !== undefined) {
    where.push('p.usuario_id = ?');
    params.push(onlyUserId);
  }
  if (statusCode && statusCode !== 'all') {
    where.push('ep.codigo = ?');
    params.push(statusCode);
  }

  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const orders = await db.all(
    `SELECT p.*, mp.nombre AS metodo_pago_nombre, mp.codigo AS metodo_pago_codigo,
            ep.nombre AS estado_nombre, ep.codigo AS estado_codigo, ep.color AS estado_color,
            u.nombre AS usuario_nombre, rev.nombre AS revertido_por_nombre
     FROM pedidos p
     INNER JOIN metodos_pago mp ON mp.id = p.metodo_pago_id
     INNER JOIN estados_pedido ep ON ep.id = p.estado_id
     LEFT JOIN usuarios u ON u.id = p.usuario_id
     LEFT JOIN usuarios rev ON rev.id = p.revertido_por_usuario_id
     ${clause}
     ORDER BY p.id DESC
     LIMIT 100`,
    params,
  );

  if (orders.length === 0) return [];

  // Single batched query for all order items (eliminates N+1 query bottleneck)
  const orderIds = orders.map((o) => o.id);
  const placeholders = orderIds.map(() => '?').join(', ');
  const allItems = await db.all(
    `SELECT pi.id, pi.pedido_id, pi.producto_id, pi.variante_id, pi.producto_nombre, pi.variante_label,
            pi.cantidad, pi.precio_unitario, pi.subtotal, pv.stock AS stock_actual,
            pv.codigo AS variante_codigo, pr.codigo AS producto_codigo, pr.imagen AS producto_imagen
     FROM pedido_items pi
     LEFT JOIN producto_variantes pv ON pv.id = pi.variante_id
     LEFT JOIN productos pr ON pr.id = pi.producto_id
     WHERE pi.pedido_id IN (${placeholders})
     ORDER BY pi.pedido_id DESC, pi.id ASC`,
    orderIds,
  );

  const itemsByOrder = new Map();
  for (const item of allItems) {
    const list = itemsByOrder.get(item.pedido_id);
    if (list) list.push(item);
    else itemsByOrder.set(item.pedido_id, [item]);
  }

  return orders.map((row) => mapTransactionRow(row, itemsByOrder.get(row.id) || []));
}

export async function listTransactionLogs(db, limit = 40, { onlyUserId = null } = {}) {
  const hasUserFilter = onlyUserId !== null && onlyUserId !== undefined;
  const clause = hasUserFilter
    ? 'WHERE (p.usuario_id = ? OR (l.pedido_id IS NULL AND l.usuario_id = ?))'
    : '';
  const params = hasUserFilter ? [onlyUserId, onlyUserId, limit] : [limit];
  const rows = await db.all(
    `SELECT l.id, l.pedido_id, p.numero_pedido, l.usuario_id, u.nombre AS usuario_nombre,
            l.accion, l.detalle, l.metadata_json, l.created_at
     FROM transaccion_logs l
     LEFT JOIN pedidos p ON p.id = l.pedido_id
     LEFT JOIN usuarios u ON u.id = l.usuario_id
     ${clause}
     ORDER BY l.id DESC
     LIMIT ?`,
    params,
  );
  return rows.map((l) => ({
    id: l.id,
    pedidoId: l.pedido_id,
    numeroPedido: l.numero_pedido,
    usuarioId: l.usuario_id,
    usuarioNombre: l.usuario_nombre,
    accion: l.accion,
    detalle: l.detalle,
    metadata:
      l.metadata_json == null
        ? null
        : typeof l.metadata_json === 'string'
          ? JSON.parse(l.metadata_json)
          : l.metadata_json,
    createdAt: l.created_at,
  }));
}

export async function createOrderTransaction(
  db,
  actorUser,
  payload,
  { allowSimulatedFailure = false, whatsappRequest = false } = {},
) {
  let requestNumber = null;
  if (whatsappRequest) {
    const key = payload?.requestKey;
    if (typeof key !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(key)) throw new ValidationError('Identificador de solicitud inválido.', 400);
    requestNumber = 'PF-WA-' + crypto.createHash('sha256').update(String(actorUser.id) + ':' + key.toLowerCase()).digest('hex').slice(0,24).toUpperCase();
    const payment = await db.get("SELECT id FROM metodos_pago WHERE codigo = 'a_coordinar' AND activo = TRUE AND deleted_at IS NULL");
    if (!payment) throw new ValidationError('Pedidos por WhatsApp temporalmente no disponibles.', 503);
    payload = { items: payload.items, metodoPagoId: payment.id, clienteNombre: actorUser.nombre, clienteEmail: actorUser.email, clienteTelefono: actorUser.whatsapp, designStatus: 'need-help' };
  }
  const clienteNombre = requireString(
    payload?.clienteNombre ?? actorUser?.nombre,
    'Nombre del cliente',
    { min: 2, max: 120, field: 'clienteNombre' },
  );
  const clienteEmail = validateEmailAddress(
    payload?.clienteEmail ?? actorUser?.email,
    'clienteEmail',
  );
  const clienteTelefono = validateOptionalPhone(
    payload?.clienteTelefono ?? actorUser?.whatsapp,
    'clienteTelefono',
  );
  const metodoPagoId = validateNumberRange(payload?.metodoPagoId, 'Método de pago', {
    min: 1,
    integer: true,
    field: 'metodoPagoId',
  });
  const designStatus = payload?.designStatus === 'need-help' ? 'need-help' : 'ready';
  const nota = optionalString(payload?.nota, 'Nota del pedido', { max: 400 }) || '';
  const simularFalloRollback = allowSimulatedFailure && Boolean(payload?.simularFalloRollback);

  if (!Array.isArray(payload?.items) || payload.items.length === 0) {
    throw new ValidationError('Debés agregar al menos un producto al pedido.', 400, 'items');
  }
  if (payload.items.length > MAX_ORDER_ITEMS) {
    throw new ValidationError(
      `El pedido no puede contener más de ${MAX_ORDER_ITEMS} líneas de producto.`,
      400,
      'items',
    );
  }

  const normalizedItems = [];
  const merged = new Map();
  for (const rawItem of payload.items) {
    const cantidad = validateNumberRange(rawItem?.cantidad, 'Cantidad', {
      min: 1,
      max: MAX_QTY_PER_VARIANT,
      integer: true,
      field: 'items',
    });

    let varianteId = rawItem?.varianteId ? Number(rawItem.varianteId) : null;
    if (!varianteId && rawItem?.productCode && rawItem?.variantCode) {
      const found = await db.get(
        `SELECT pv.id
         FROM producto_variantes pv
         INNER JOIN productos p ON p.id = pv.producto_id
         WHERE p.codigo = ? AND pv.codigo = ?`,
        [String(rawItem.productCode), String(rawItem.variantCode)],
      );
      varianteId = found?.id ?? null;
    }

    if (!varianteId || !Number.isInteger(varianteId) || varianteId < 1) {
      throw new ValidationError('Variante de producto inválida en el detalle del pedido.', 400, 'items');
    }

    const combinedQty = (merged.get(varianteId) || 0) + cantidad;
    if (combinedQty > MAX_QTY_PER_VARIANT) {
      throw new ValidationError(
        `La cantidad acumulada por variante no puede superar las ${MAX_QTY_PER_VARIANT} unidades.`,
        400,
        'items',
      );
    }
    merged.set(varianteId, combinedQty);
  }
  for (const [varianteId, cantidad] of merged.entries()) {
    normalizedItems.push({ varianteId, cantidad });
  }
  // Deterministic lock ordering by varianteId ascending prevents AB-BA deadlocks under PostgreSQL FOR UPDATE
  normalizedItems.sort((a, b) => a.varianteId - b.varianteId);

  const initialStatus = await db.get(
    "SELECT id FROM estados_pedido WHERE codigo = 'pendiente' AND activo = TRUE AND deleted_at IS NULL",
  );
  if (!initialStatus) {
    throw new ValidationError('No existe el estado inicial "pendiente" en la tabla maestra.', 500);
  }

  const numeroPedido = requestNumber || generateOrderNumber();
  const lockClause = db.engine === 'postgresql' ? ' FOR UPDATE OF pv' : '';

  try {
    const orderId = await runInTransaction(db, async (tx) => {
      if (requestNumber) {
        const existing = await tx.get('SELECT id FROM pedidos WHERE numero_pedido = ? AND usuario_id = ?', [requestNumber, actorUser.id]);
        if (existing) return existing.id;
      }
      const paymentMethod = await tx.get(
        'SELECT id, nombre, descuento_pct, activo, deleted_at FROM metodos_pago WHERE id = ?',
        [metodoPagoId],
      );
      if (!paymentMethod || !paymentMethod.activo || paymentMethod.deleted_at) {
        throw new ValidationError('El método de pago seleccionado no está disponible.', 400, 'metodoPagoId');
      }

      const headerInfo = await tx.run(
        `INSERT INTO pedidos (
           numero_pedido, usuario_id, cliente_nombre, cliente_email, cliente_telefono,
           metodo_pago_id, estado_id, design_status, nota, stock_confirmado
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          numeroPedido,
          actorUser?.id ?? null,
          clienteNombre,
          clienteEmail,
          clienteTelefono,
          paymentMethod.id,
          initialStatus.id,
          designStatus,
          nota,
          db.engine === 'postgresql' ? !whatsappRequest : Number(!whatsappRequest),
        ],
      );

      const newOrderId = Number(headerInfo.lastInsertRowid);
      let subtotal = 0;
      let totalQty = 0;
      const deductedSummary = [];

      for (const item of normalizedItems) {
        const variant = await tx.get(
          `SELECT pv.id, pv.producto_id, pv.label, pv.extra_price, pv.stock, pv.activo AS var_activo,
                  p.nombre AS producto_nombre, p.precio_base, p.descuento_pct, p.activo AS prod_activo, p.deleted_at AS prod_deleted,
                  c.activo AS cat_activo, c.deleted_at AS cat_deleted
           FROM producto_variantes pv
           INNER JOIN productos p ON p.id = pv.producto_id
           INNER JOIN categorias c ON c.id = p.categoria_id
           WHERE pv.id = ?${lockClause}`,
          [item.varianteId],
        );

        if (
          !variant ||
          !variant.var_activo ||
          !variant.prod_activo ||
          variant.prod_deleted ||
          !variant.cat_activo ||
          variant.cat_deleted
        ) {
          throw new ValidationError(
            `La variante #${item.varianteId} no existe o fue dada de baja. Transacción revertida (ROLLBACK).`,
            400,
          );
        }

        if (variant.stock < item.cantidad) {
          throw new ValidationError(
            `Stock insuficiente para "${variant.producto_nombre} (${variant.label})": disponibles ${variant.stock}, solicitados ${item.cantidad}. Se ejecutó ROLLBACK automático sin modificar el stock.`,
            409,
          );
        }

        const listUnitPrice = Number(variant.precio_base) + Number(variant.extra_price);
        const productDiscountPct = Number(variant.descuento_pct || 0);
        const unitPrice =
          productDiscountPct > 0
            ? Math.round(listUnitPrice * (1 - productDiscountPct / 100))
            : listUnitPrice;
        const lineSubtotal = unitPrice * item.cantidad;
        if (
          !Number.isFinite(lineSubtotal) ||
          lineSubtotal > MAX_MONETARY_AMOUNT ||
          subtotal + lineSubtotal > MAX_MONETARY_AMOUNT
        ) {
          throw new ValidationError(
            'El importe total del pedido supera el límite máximo permitido.',
            400,
            'items',
          );
        }

        if (!whatsappRequest) await tx.run('UPDATE producto_variantes SET stock = stock - ? WHERE id = ?', [item.cantidad, variant.id]);

        await tx.run(
          `INSERT INTO pedido_items (
             pedido_id, producto_id, variante_id, producto_nombre, variante_label,
             cantidad, precio_unitario, subtotal
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newOrderId,
            variant.producto_id,
            variant.id,
            variant.producto_nombre,
            variant.label,
            item.cantidad,
            unitPrice,
            lineSubtotal,
          ],
        );

        subtotal += lineSubtotal;
        totalQty += item.cantidad;
        deductedSummary.push({
          varianteId: variant.id,
          producto: variant.producto_nombre,
          variante: variant.label,
          cantidad: item.cantidad,
        });
      }

      if (simularFalloRollback) {
        const engineLabel = db.engine === 'postgresql' ? 'PostgreSQL' : 'SQLite';
        throw new ValidationError(
          `Fallo simulado en el pedido ${numeroPedido}: se ejecutó ROLLBACK ${engineLabel} atómico. El pedido no fue guardado y el stock de todos los ítems permaneció intacto.`,
          409,
        );
      }

      const wholesalePct = computeWholesaleDiscountPct(totalQty);
      const wholesaleMonto = Math.round((subtotal * wholesalePct) / 100);
      const afterWholesale = subtotal - wholesaleMonto;
      const payPct = whatsappRequest ? 0 : Number(paymentMethod.descuento_pct || 0);
      const payMonto = Math.round((afterWholesale * payPct) / 100);
      const finalTotal = Math.max(0, afterWholesale - payMonto);

      await tx.run(
        `UPDATE pedidos
         SET subtotal = ?, descuento_mayorista_pct = ?, descuento_mayorista_monto = ?,
             descuento_pago_pct = ?, descuento_pago_monto = ?, total = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [subtotal, wholesalePct, wholesaleMonto, payPct, payMonto, finalTotal, newOrderId],
      );

      await tx.run(
        `INSERT INTO transaccion_logs (pedido_id, usuario_id, accion, detalle, metadata_json)
         VALUES (?, ?, ?, ?, ?)`,
        [
          newOrderId,
          actorUser?.id ?? null,
          whatsappRequest ? 'CAMBIO_ESTADO' : 'CREACION_COMMIT',
          whatsappRequest ? `Solicitud ${numeroPedido} registrada desde WhatsApp. Pendiente de confirmación; sin descuento de stock.` : `Pedido ${numeroPedido} confirmado con ${totalQty} u. (Total $${finalTotal}). Stock descontado atómicamente.`,
          JSON.stringify({ numeroPedido, totalQty, finalTotal, items: deductedSummary }),
        ],
      );

      return newOrderId;
    });

    return getTransactionById(db, orderId);
  } catch (err) {
    if (requestNumber) {
      const existing = await db.get('SELECT id FROM pedidos WHERE numero_pedido = ? AND usuario_id = ?', [requestNumber, actorUser.id]);
      if (existing) return getTransactionById(db, existing.id);
    }
    try {
      const safeDetail =
        err instanceof ValidationError
          ? err.message
          : 'Error interno durante la transacción; los cambios fueron revertidos.';
      await db.run(
        `INSERT INTO transaccion_logs (pedido_id, usuario_id, accion, detalle, metadata_json)
         VALUES (NULL, ?, 'CREACION_ROLLBACK', ?, ?)`,
        [
          actorUser?.id ?? null,
          `ROLLBACK automático al intentar crear ${numeroPedido}: ${safeDetail}`,
          JSON.stringify({
            numeroPedido,
            simulated: simularFalloRollback,
            itemsCount: normalizedItems.length,
            items: normalizedItems.slice(0, 20),
          }),
        ],
      );
      await db.run(
        `DELETE FROM transaccion_logs
         WHERE id NOT IN (SELECT id FROM transaccion_logs ORDER BY id DESC LIMIT 5000)`,
      );
    } catch {
      // Ignore audit log failure
    }
    throw err;
  }
}

export async function updateOrderStatusTransaction(db, actorUser, orderIdRaw, estadoIdRaw, { confirmRequest = false } = {}) {
  const orderId = validateNumberRange(orderIdRaw, 'ID de pedido', { min: 1, integer: true });
  const estadoId = validateNumberRange(estadoIdRaw, 'Estado de pedido', { min: 1, integer: true, field: 'estadoId' });

  const nextStatus = await db.get(
    'SELECT id, codigo, nombre, activo FROM estados_pedido WHERE id = ?',
    [estadoId],
  );
  if (!nextStatus || !nextStatus.activo) {
    throw new ValidationError('El estado seleccionado no existe o está inactivo.', 400, 'estadoId');
  }
  if (nextStatus.codigo === 'revertido') {
    throw new ValidationError(
      'Para revertir un pedido y restaurar su stock, usá la acción "Revertir transacción (Rollback)".',
      400,
    );
  }

  const lockClause = db.engine === 'postgresql' ? ' FOR UPDATE OF p' : '';

  await runInTransaction(db, async (tx) => {
    const order = await tx.get(
      `SELECT p.id, p.numero_pedido, p.estado_id, p.revertido, p.stock_confirmado FROM pedidos p WHERE p.id = ?${lockClause}`,
      [orderId],
    );
    if (!order) throw new ValidationError('Pedido no encontrado.', 404);
    if (order.revertido) {
      throw new ValidationError('No se puede cambiar el estado de una transacción que ya fue revertida.', 409);
    }

    if (confirmRequest && order.stock_confirmado) return;
    const shouldConfirm = !order.stock_confirmado && (confirmRequest || nextStatus.codigo !== 'pendiente');
    if (shouldConfirm) {
      const items = await tx.all('SELECT variante_id, cantidad FROM pedido_items WHERE pedido_id = ? ORDER BY variante_id ASC', [orderId]);
      for (const item of items) {
        const reserved = await tx.run(
          `UPDATE producto_variantes SET stock = stock - ? WHERE id = ? AND stock >= ? AND activo = TRUE
           AND producto_id IN (SELECT p.id FROM productos p INNER JOIN categorias c ON c.id = p.categoria_id WHERE p.activo = TRUE AND p.deleted_at IS NULL AND c.activo = TRUE AND c.deleted_at IS NULL)`,
          [item.cantidad, item.variante_id, item.cantidad],
        );
        if (reserved.changes !== 1) throw new ValidationError('Stock insuficiente o producto no disponible. El pedido sigue pendiente.', 409);
      }
      await tx.run('UPDATE pedidos SET stock_confirmado = TRUE WHERE id = ?', [orderId]);
    }
    const upd = await tx.run(
      "UPDATE pedidos SET estado_id = ?, updated_at = datetime('now') WHERE id = ? AND revertido = FALSE",
      [nextStatus.id, orderId],
    );
    if (upd.changes !== 1) {
      throw new ValidationError('No se puede cambiar el estado de una transacción que ya fue revertida.', 409);
    }
    await tx.run(
      `INSERT INTO transaccion_logs (pedido_id, usuario_id, accion, detalle, metadata_json)
       VALUES (?, ?, ?, ?, ?)`,
      [
        orderId,
        actorUser?.id ?? null,
        shouldConfirm ? 'CREACION_COMMIT' : 'CAMBIO_ESTADO',
        shouldConfirm ? `Pedido ${order.numero_pedido} confirmado por el taller. Stock descontado.` : `Pedido ${order.numero_pedido} actualizado a estado "${nextStatus.nombre}".`,
        JSON.stringify({ anteriorEstadoId: order.estado_id, nuevoEstadoId: nextStatus.id }),
      ],
    );
  });

  return getTransactionById(db, orderId);
}

export async function rollbackOrderTransaction(
  db,
  actorUser,
  orderIdRaw,
  rawMotivo,
  { allowOnlyOwnPending = false } = {},
) {
  const orderId = validateNumberRange(orderIdRaw, 'ID de pedido', { min: 1, integer: true });
  const motivo = requireString(rawMotivo, 'Motivo de reversión / rollback', {
    min: 3,
    max: 300,
    field: 'motivo',
  });

  const revertedStatus = await db.get("SELECT id FROM estados_pedido WHERE codigo = 'revertido'");
  if (!revertedStatus) {
    throw new ValidationError('No existe el estado "revertido" en la tabla maestra.', 500);
  }

  const lockClause = db.engine === 'postgresql' ? ' FOR UPDATE OF p' : '';

  await runInTransaction(db, async (tx) => {
    const order = await tx.get(
      `SELECT p.id, p.numero_pedido, p.usuario_id, p.revertido, p.stock_confirmado, ep.codigo AS estado_codigo
       FROM pedidos p
       INNER JOIN estados_pedido ep ON ep.id = p.estado_id
       WHERE p.id = ?${lockClause}`,
      [orderId],
    );

    if (!order) {
      throw new ValidationError('Pedido no encontrado.', 404);
    }
    // Check ownership BEFORE leaking order state (reverted/non-pending) to prevent cross-customer oracles
    if (allowOnlyOwnPending && order.usuario_id !== actorUser?.id) {
      throw new ValidationError('Pedido no encontrado.', 404);
    }
    if (order.revertido) {
      throw new ValidationError('Esta transacción ya fue revertida anteriormente.', 409);
    }
    if (allowOnlyOwnPending && order.estado_codigo !== 'pendiente') {
      throw new ValidationError('Solo podés cancelar pedidos que aún estén en estado Pendiente.', 409);
    }

    // Atomically claim the rollback transition BEFORE restoring stock
    const claimed = await tx.run(
      `UPDATE pedidos
       SET revertido = TRUE,
           estado_id = ?,
           revertido_at = datetime('now'),
           revertido_motivo = ?,
           revertido_por_usuario_id = ?,
           updated_at = datetime('now')
       WHERE id = ? AND revertido = FALSE`,
      [revertedStatus.id, motivo, actorUser?.id ?? null, orderId],
    );
    if (claimed.changes !== 1) {
      throw new ValidationError('Esta transacción ya fue revertida anteriormente.', 409);
    }

    const items = await tx.all(
      'SELECT variante_id, producto_nombre, variante_label, cantidad FROM pedido_items WHERE pedido_id = ? ORDER BY variante_id ASC',
      [orderId],
    );

    for (const item of order.stock_confirmado ? items : []) {
      await tx.run('UPDATE producto_variantes SET stock = stock + ? WHERE id = ?', [
        item.cantidad,
        item.variante_id,
      ]);
    }

    await tx.run(
      `INSERT INTO transaccion_logs (pedido_id, usuario_id, accion, detalle, metadata_json)
       VALUES (?, ?, 'REVERSION_ROLLBACK', ?, ?)`,
      [
        orderId,
        actorUser?.id ?? null,
        `Transacción ${order.numero_pedido} revertida (Rollback). Stock restaurado en ${order.stock_confirmado ? items.length : 0} ítem(s). Motivo: ${motivo}`,
        JSON.stringify({ motivo, restoredItems: order.stock_confirmado ? items : [] }),
      ],
    );
  });

  return getTransactionById(db, orderId);
}

export async function getDashboardStats(
  db,
  actorUser,
  { canSeeAllTransactions = false, canSeeUsers = false } = {},
) {
  const [
    usuariosActivosRow,
    usuariosBajaRow,
    perfilesActivosRow,
    productosActivosRow,
    stockTotalRow,
    pedidosConfirmados,
    pedidosPendientesRow,
    pedidosRevertidosRow,
    misPedidosCountRow,
    tablasCountRow,
    modulosCountRow,
    recentLogs,
  ] = await Promise.all([
    canSeeUsers
      ? db.get('SELECT COUNT(*) AS c FROM usuarios WHERE activo = TRUE AND deleted_at IS NULL')
      : Promise.resolve(null),
    canSeeUsers
      ? db.get('SELECT COUNT(*) AS c FROM usuarios WHERE activo = FALSE OR deleted_at IS NOT NULL')
      : Promise.resolve(null),
    canSeeUsers
      ? db.get('SELECT COUNT(*) AS c FROM perfiles WHERE activo = TRUE AND deleted_at IS NULL')
      : Promise.resolve(null),
    db.get('SELECT COUNT(*) AS c FROM productos WHERE activo = TRUE AND deleted_at IS NULL'),
    canSeeUsers || canSeeAllTransactions
      ? db.get(
          `SELECT COALESCE(SUM(pv.stock), 0) AS s
           FROM producto_variantes pv
           INNER JOIN productos p ON p.id = pv.producto_id
           WHERE p.activo = TRUE AND pv.activo = TRUE`,
        )
      : Promise.resolve(null),
    canSeeAllTransactions
      ? db.get('SELECT COUNT(*) AS c, COALESCE(SUM(total), 0) AS monto FROM pedidos WHERE revertido = FALSE AND stock_confirmado = TRUE')
      : db.get(
          'SELECT COUNT(*) AS c, COALESCE(SUM(total), 0) AS monto FROM pedidos WHERE revertido = FALSE AND stock_confirmado = TRUE AND usuario_id = ?',
          [actorUser.id],
        ),
    canSeeAllTransactions
      ? db.get('SELECT COUNT(*) AS c FROM pedidos WHERE revertido = FALSE AND stock_confirmado = FALSE')
      : db.get('SELECT COUNT(*) AS c FROM pedidos WHERE revertido = FALSE AND stock_confirmado = FALSE AND usuario_id = ?', [actorUser.id]),
    canSeeAllTransactions
      ? db.get('SELECT COUNT(*) AS c FROM pedidos WHERE revertido = TRUE')
      : db.get('SELECT COUNT(*) AS c FROM pedidos WHERE revertido = TRUE AND usuario_id = ?', [actorUser.id]),
    db.get('SELECT COUNT(*) AS c FROM pedidos WHERE usuario_id = ?', [actorUser.id]),
    canSeeUsers
      ? db.engine === 'postgresql'
        ? db.get(
            "SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
          )
        : db.get(
            "SELECT COUNT(*) AS c FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
          )
      : Promise.resolve(null),
    canSeeUsers
      ? db.get('SELECT COUNT(*) AS c FROM modulos WHERE activo = TRUE')
      : Promise.resolve(null),
    listTransactionLogs(db, 8, {
      onlyUserId: canSeeAllTransactions ? null : actorUser.id,
    }),
  ]);

  return {
    scope: canSeeAllTransactions ? 'global' : 'personal',
    usuariosActivos: canSeeUsers ? Number(usuariosActivosRow?.c || 0) : null,
    usuariosBaja: canSeeUsers ? Number(usuariosBajaRow?.c || 0) : null,
    perfilesActivos: canSeeUsers ? Number(perfilesActivosRow?.c || 0) : null,
    productosActivos: Number(productosActivosRow?.c || 0),
    stockTotal: canSeeUsers || canSeeAllTransactions ? Number(stockTotalRow?.s || 0) : null,
    pedidosConfirmados: Number(pedidosConfirmados?.c || 0),
    pedidosPendientes: Number(pedidosPendientesRow?.c || 0),
    facturacionConfirmada: Number(pedidosConfirmados?.monto || 0),
    pedidosRevertidos: Number(pedidosRevertidosRow?.c || 0),
    misPedidosCount: Number(misPedidosCountRow?.c || 0),
    tablasCount: canSeeUsers ? Number(tablasCountRow?.c || 0) : null,
    modulosCount: canSeeUsers ? Number(modulosCountRow?.c || 0) : null,
    recentLogs,
  };
}
