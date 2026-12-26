import { runInTransaction } from '../db.mjs';
import {
  optionalString,
  requireString,
  validateCodeFormat,
  validateHexColor,
  validateNumberRange,
  validateSafeImageUrl,
  ValidationError,
} from '../validation.mjs';

const MAX_VARIANTS_PER_PRODUCT = 50;

async function setMasterRowActive(executor, table, id, active) {
  const sql = active
    ? `UPDATE ${table} SET activo = TRUE, deleted_at = NULL, updated_at = datetime('now') WHERE id = ?`
    : `UPDATE ${table} SET activo = FALSE, deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`;
  await executor.run(sql, [id]);
}

function validateVariantFields(v, field) {
  return {
    label: requireString(v.label, 'Nombre de variante', { min: 1, max: 120, field }),
    extraPrice: validateNumberRange(v.extraPrice ?? 0, 'Recargo de variante', { min: 0, max: 50000000 }),
    stock: validateNumberRange(v.stock ?? 0, 'Stock de variante', { min: 0, max: 1000000, integer: true }),
  };
}

// ============================================================================
// Categorías
// ============================================================================

export async function listCategories(db, { onlyActive = false, id = null } = {}) {
  const where = [];
  const params = [];
  if (onlyActive) where.push('c.activo = TRUE AND c.deleted_at IS NULL');
  if (id !== null) {
    where.push('c.id = ?');
    params.push(id);
  }
  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.all(
    `SELECT c.id, c.codigo, c.nombre, c.descripcion, c.activo, c.deleted_at,
            (SELECT COUNT(*) FROM productos p WHERE p.categoria_id = c.id AND p.activo = TRUE AND p.deleted_at IS NULL) AS productos_count
     FROM categorias c
     ${clause}
     ORDER BY c.activo DESC, c.id ASC`,
    params,
  );
  return rows.map((r) => ({
    id: r.id,
    codigo: r.codigo,
    nombre: r.nombre,
    descripcion: r.descripcion,
    activo: Boolean(r.activo) && !r.deleted_at,
    deletedAt: r.deleted_at,
    productosCount: Number(r.productos_count || 0),
  }));
}

export async function createCategory(db, payload) {
  const codigo = validateCodeFormat(payload?.codigo, 'Código de categoría', 'codigo');
  const nombre = requireString(payload?.nombre, 'Nombre de categoría', { min: 2, max: 120, field: 'nombre' });
  const descripcion = optionalString(payload?.descripcion, 'Descripción', { max: 300 }) || '';

  if (await db.get('SELECT id FROM categorias WHERE lower(codigo) = ?', [codigo])) {
    throw new ValidationError('Ya existe una categoría con ese código.', 409, 'codigo');
  }
  if (await db.get('SELECT id FROM categorias WHERE lower(nombre) = ?', [nombre.toLowerCase()])) {
    throw new ValidationError('Ya existe una categoría con ese nombre.', 409, 'nombre');
  }

  const info = await db.run(
    'INSERT INTO categorias (codigo, nombre, descripcion, activo) VALUES (?, ?, ?, TRUE)',
    [codigo, nombre, descripcion],
  );

  return (await listCategories(db, { id: Number(info.lastInsertRowid) }))[0];
}

export async function updateCategory(db, categoryId, payload) {
  const id = validateNumberRange(categoryId, 'ID de categoría', { min: 1, integer: true });
  const existing = await db.get('SELECT * FROM categorias WHERE id = ?', [id]);
  if (!existing) throw new ValidationError('Categoría no encontrada.', 404);

  const nombre = requireString(payload?.nombre, 'Nombre de categoría', { min: 2, max: 120, field: 'nombre' });
  const descripcion = optionalString(payload?.descripcion, 'Descripción', { max: 300 }) || '';

  if (await db.get('SELECT id FROM categorias WHERE lower(nombre) = ? AND id != ?', [nombre.toLowerCase(), id])) {
    throw new ValidationError('Ya existe otra categoría con ese nombre.', 409, 'nombre');
  }

  await db.run(
    "UPDATE categorias SET nombre = ?, descripcion = ?, updated_at = datetime('now') WHERE id = ?",
    [nombre, descripcion, id],
  );

  return (await listCategories(db, { id }))[0];
}

export async function toggleCategoryActive(db, categoryId, active) {
  const id = validateNumberRange(categoryId, 'ID de categoría', { min: 1, integer: true });
  await runInTransaction(db, async (tx) => {
    const existing = await tx.get('SELECT id FROM categorias WHERE id = ?', [id]);
    if (!existing) throw new ValidationError('Categoría no encontrada.', 404);

    if (!active) {
      const activeProdsRow = await tx.get(
        'SELECT COUNT(*) AS c FROM productos WHERE categoria_id = ? AND activo = TRUE AND deleted_at IS NULL',
        [id],
      );
      const activeProds = Number(activeProdsRow?.c || 0);
      if (activeProds > 0) {
        throw new ValidationError(
          `No se puede dar de baja la categoría porque tiene ${activeProds} producto(s) activo(s).`,
          409,
        );
      }
    }
    await setMasterRowActive(tx, 'categorias', id, active);
  });

  return (await listCategories(db, { id }))[0];
}

// ============================================================================
// Productos y Variantes
// ============================================================================

export async function listProducts(db, { onlyActive = false, id = null } = {}) {
  const where = [];
  const params = [];
  if (onlyActive) {
    where.push('p.activo = TRUE AND p.deleted_at IS NULL AND c.activo = TRUE AND c.deleted_at IS NULL');
  }
  if (id !== null) {
    where.push('p.id = ?');
    params.push(id);
  }
  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const products = await db.all(
    `SELECT p.id, p.codigo, p.nombre, p.categoria_id, c.codigo AS categoria_codigo, c.nombre AS categoria_nombre,
            p.detalle, p.spec, p.precio_base, p.descuento_pct, p.badge, p.imagen, p.alt, p.activo, p.deleted_at
     FROM productos p
     INNER JOIN categorias c ON c.id = p.categoria_id
     ${clause}
     ORDER BY p.activo DESC, p.id ASC`,
    params,
  );

  if (products.length === 0) return [];

  const varWhere = [];
  const varParams = [];
  if (onlyActive) {
    // Exclude variants whose parent product or category is disabled in SQL,
    // rather than fetching and grouping records that cannot be returned.
    varWhere.push(`activo = TRUE AND producto_id IN (
      SELECT p.id FROM productos p INNER JOIN categorias c ON c.id = p.categoria_id
      WHERE p.activo = TRUE AND p.deleted_at IS NULL AND c.activo = TRUE AND c.deleted_at IS NULL
    )`);
  }
  if (id !== null) {
    varWhere.push('producto_id = ?');
    varParams.push(id);
  }
  const varClause = varWhere.length > 0 ? `WHERE ${varWhere.join(' AND ')}` : '';
  const variants = await db.all(
    `SELECT id, producto_id, codigo, label, extra_price, stock, activo
     FROM producto_variantes
     ${varClause}
     ORDER BY id ASC`,
    varParams,
  );

  const byProd = new Map();
  for (const v of variants) {
    if (!byProd.has(v.producto_id)) byProd.set(v.producto_id, []);
    byProd.get(v.producto_id).push({
      id: v.id,
      codigo: v.codigo,
      label: v.label,
      extraPrice: Number(v.extra_price),
      stock: Number(v.stock),
      activo: Boolean(v.activo),
    });
  }

  return products.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    nombre: p.nombre,
    categoriaId: p.categoria_id,
    categoriaCodigo: p.categoria_codigo,
    categoriaNombre: p.categoria_nombre,
    detalle: p.detalle,
    spec: p.spec,
    precioBase: Number(p.precio_base),
    descuentoPct: Number(p.descuento_pct || 0),
    badge: p.badge,
    imagen: p.imagen,
    alt: p.alt,
    activo: Boolean(p.activo) && !p.deleted_at,
    deletedAt: p.deleted_at,
    variantes: byProd.get(p.id) || [],
  }));
}

export async function createProduct(db, payload) {
  const codigo = validateCodeFormat(payload?.codigo, 'Código del producto', 'codigo');
  const nombre = requireString(payload?.nombre, 'Nombre del producto', { min: 2, max: 160, field: 'nombre' });
  const categoriaId = validateNumberRange(payload?.categoriaId, 'Categoría', { min: 1, integer: true, field: 'categoriaId' });
  const precioBase = validateNumberRange(payload?.precioBase, 'Precio base', { min: 0, max: 50000000, field: 'precioBase' });
  const descuentoPct = validateNumberRange(payload?.descuentoPct ?? 0, 'Descuento (%)', {
    min: 0,
    max: 99,
    field: 'descuentoPct',
  });
  const detalle = optionalString(payload?.detalle, 'Detalle', { max: 400 }) || '';
  const spec = optionalString(payload?.spec, 'Especificación', { max: 160 }) || '';
  const badge = optionalString(payload?.badge, 'Etiqueta', { max: 60 });
  const imagen = validateSafeImageUrl(payload?.imagen, 'imagen');
  const alt = optionalString(payload?.alt, 'Texto alternativo', { max: 240 }) || nombre;

  if (await db.get('SELECT id FROM productos WHERE lower(codigo) = ?', [codigo])) {
    throw new ValidationError('Ya existe un producto con ese código.', 409, 'codigo');
  }
  if (await db.get('SELECT id FROM productos WHERE lower(nombre) = ?', [nombre.toLowerCase()])) {
    throw new ValidationError('Ya existe un producto con ese nombre.', 409, 'nombre');
  }
  const cat = await db.get('SELECT id, activo, deleted_at FROM categorias WHERE id = ?', [categoriaId]);
  if (!cat || !cat.activo || cat.deleted_at) {
    throw new ValidationError('La categoría seleccionada no existe o está inactiva.', 400, 'categoriaId');
  }

  const rawVariants =
    Array.isArray(payload?.variantes) && payload.variantes.length > 0
      ? payload.variantes
      : [{ codigo: 'estandar', label: 'Estándar', extraPrice: 0, stock: Number(payload?.stockInicial ?? 10) }];
  if (rawVariants.length > MAX_VARIANTS_PER_PRODUCT) {
    throw new ValidationError(
      `Un producto no puede tener más de ${MAX_VARIANTS_PER_PRODUCT} variantes.`,
      400,
      'variantes',
    );
  }

  const validatedVariants = [];
  const seenCodes = new Set();
  for (const v of rawVariants) {
    const vCode = validateCodeFormat(v.codigo, 'Código de variante', 'variantes');
    if (seenCodes.has(vCode)) {
      throw new ValidationError(`Código de variante duplicado: "${vCode}".`, 400, 'variantes');
    }
    seenCodes.add(vCode);
    validatedVariants.push({
      codigo: vCode,
      ...validateVariantFields(v, 'variantes'),
    });
  }

  const productId = await runInTransaction(db, async (tx) => {
    const info = await tx.run(
      `INSERT INTO productos (codigo, nombre, categoria_id, detalle, spec, precio_base, descuento_pct, badge, imagen, alt, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
      [codigo, nombre, categoriaId, detalle, spec, precioBase, descuentoPct, badge, imagen, alt],
    );

    const newId = Number(info.lastInsertRowid);
    for (const v of validatedVariants) {
      await tx.run(
        `INSERT INTO producto_variantes (producto_id, codigo, label, extra_price, stock, activo)
         VALUES (?, ?, ?, ?, ?, TRUE)`,
        [newId, v.codigo, v.label, v.extraPrice, v.stock],
      );
    }
    return newId;
  });

  return (await listProducts(db, { id: productId }))[0];
}

export async function updateProduct(db, productId, payload) {
  const id = validateNumberRange(productId, 'ID de producto', { min: 1, integer: true });
  const existing = await db.get('SELECT * FROM productos WHERE id = ?', [id]);
  if (!existing) throw new ValidationError('Producto no encontrado.', 404);

  const nombre = requireString(payload?.nombre, 'Nombre del producto', { min: 2, max: 160, field: 'nombre' });
  const categoriaId = validateNumberRange(payload?.categoriaId, 'Categoría', { min: 1, integer: true, field: 'categoriaId' });
  const precioBase = validateNumberRange(payload?.precioBase, 'Precio base', { min: 0, max: 50000000, field: 'precioBase' });
  const descuentoPct =
    payload?.descuentoPct === undefined
      ? Number(existing.descuento_pct || 0)
      : validateNumberRange(payload.descuentoPct, 'Descuento (%)', {
          min: 0,
          max: 99,
          field: 'descuentoPct',
        });
  const detalle = optionalString(payload?.detalle, 'Detalle', { max: 400 }) ?? existing.detalle;
  const spec = optionalString(payload?.spec, 'Especificación', { max: 160 }) ?? existing.spec;
  const badge = payload?.badge === undefined ? existing.badge : optionalString(payload.badge, 'Etiqueta', { max: 60 });
  const imagen =
    payload?.imagen === undefined ? existing.imagen : validateSafeImageUrl(payload.imagen, 'imagen');
  const alt = optionalString(payload?.alt, 'Texto alternativo', { max: 240 }) ?? existing.alt;

  if (await db.get('SELECT id FROM productos WHERE lower(nombre) = ? AND id != ?', [nombre.toLowerCase(), id])) {
    throw new ValidationError('Ya existe otro producto con ese nombre.', 409, 'nombre');
  }
  const cat = await db.get('SELECT id, activo, deleted_at FROM categorias WHERE id = ?', [categoriaId]);
  if (!cat || !cat.activo || cat.deleted_at) {
    throw new ValidationError('La categoría seleccionada no existe o está inactiva.', 400, 'categoriaId');
  }

  await runInTransaction(db, async (tx) => {
    await tx.run(
      `UPDATE productos
       SET nombre = ?, categoria_id = ?, precio_base = ?, descuento_pct = ?, detalle = ?, spec = ?, badge = ?, imagen = ?, alt = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [nombre, categoriaId, precioBase, descuentoPct, detalle, spec, badge, imagen, alt, id],
    );

    if (Array.isArray(payload?.variantes)) {
      if (payload.variantes.length > MAX_VARIANTS_PER_PRODUCT) {
        throw new ValidationError(
          `Un producto no puede tener más de ${MAX_VARIANTS_PER_PRODUCT} variantes.`,
          400,
          'variantes',
        );
      }
      for (const v of payload.variantes) {
        const { label, extraPrice, stock } = validateVariantFields(v);
        if (v.id) {
          const vId = validateNumberRange(v.id, 'ID de variante', { min: 1, integer: true });
          await tx.run(
            'UPDATE producto_variantes SET label = ?, extra_price = ?, stock = ? WHERE id = ? AND producto_id = ?',
            [label, extraPrice, stock, vId, id],
          );
        } else {
          const vCode = validateCodeFormat(v.codigo, 'Código de variante');
          const dupVar = await tx.get(
            'SELECT id FROM producto_variantes WHERE producto_id = ? AND lower(codigo) = ?',
            [id, vCode],
          );
          if (dupVar) {
            throw new ValidationError(`Ya existe una variante con código "${vCode}" en este producto.`, 409);
          }
          await tx.run(
            'INSERT INTO producto_variantes (producto_id, codigo, label, extra_price, stock, activo) VALUES (?, ?, ?, ?, ?, TRUE)',
            [id, vCode, label, extraPrice, stock],
          );
        }
      }
    }
  });

  return (await listProducts(db, { id }))[0];
}

export async function applyProductDiscounts(db, payload) {
  const rawIds = payload?.productIds;
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    throw new ValidationError('Seleccioná al menos un producto para aplicar el descuento.', 400, 'productIds');
  }
  if (rawIds.length > 200) {
    throw new ValidationError('No podés modificar más de 200 productos a la vez.', 400, 'productIds');
  }
  const uniqueIds = [
    ...new Set(
      rawIds.map((raw) =>
        validateNumberRange(raw, 'ID de producto', { min: 1, integer: true, field: 'productIds' }),
      ),
    ),
  ];
  const descuentoPct = validateNumberRange(payload?.descuentoPct ?? 0, 'Descuento (%)', {
    min: 0,
    max: 99,
    field: 'descuentoPct',
  });

  await runInTransaction(db, async (tx) => {
    const placeholders = uniqueIds.map(() => '?').join(', ');
    const foundRows = await tx.all(
      `SELECT id FROM productos WHERE id IN (${placeholders})`,
      uniqueIds,
    );
    if (foundRows.length !== uniqueIds.length) {
      const foundSet = new Set(foundRows.map((r) => Number(r.id)));
      const missingId = uniqueIds.find((id) => !foundSet.has(id));
      throw new ValidationError(`El producto #${missingId} no existe.`, 404, 'productIds');
    }
    await tx.run(
      `UPDATE productos SET descuento_pct = ?, updated_at = datetime('now') WHERE id IN (${placeholders})`,
      [descuentoPct, ...uniqueIds],
    );
  });

  return listProducts(db);
}

export async function toggleProductActive(db, productId, active) {
  const id = validateNumberRange(productId, 'ID de producto', { min: 1, integer: true });
  const existing = await db.get('SELECT id, categoria_id FROM productos WHERE id = ?', [id]);
  if (!existing) throw new ValidationError('Producto no encontrado.', 404);

  if (active) {
    const cat = await db.get('SELECT id, activo, deleted_at FROM categorias WHERE id = ?', [
      existing.categoria_id,
    ]);
    if (!cat || !cat.activo || cat.deleted_at) {
      throw new ValidationError(
        'No se puede reactivar el producto porque su categoría está dada de baja. Reactivá la categoría primero.',
        409,
      );
    }
  }
  await setMasterRowActive(db, 'productos', id, active);
  return (await listProducts(db, { id }))[0];
}

// ============================================================================
// Métodos de Pago
// ============================================================================

export async function listPaymentMethods(db, { onlyActive = false, id = null } = {}) {
  const where = [];
  const params = [];
  if (onlyActive) where.push('activo = TRUE AND deleted_at IS NULL');
  if (id !== null) {
    where.push('id = ?');
    params.push(id);
  }
  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.all(
    `SELECT id, codigo, nombre, descripcion, descuento_pct, activo, deleted_at
     FROM metodos_pago
     ${clause}
     ORDER BY activo DESC, id ASC`,
    params,
  );
  return rows.map((r) => ({
    id: r.id,
    codigo: r.codigo,
    nombre: r.nombre,
    descripcion: r.descripcion,
    descuentoPct: Number(r.descuento_pct),
    activo: Boolean(r.activo) && !r.deleted_at,
    deletedAt: r.deleted_at,
  }));
}

export async function createPaymentMethod(db, payload) {
  const codigo = validateCodeFormat(payload?.codigo, 'Código del método de pago', 'codigo');
  const nombre = requireString(payload?.nombre, 'Nombre del método de pago', { min: 2, max: 120, field: 'nombre' });
  const descripcion = optionalString(payload?.descripcion, 'Descripción', { max: 300 }) || '';
  const descuentoPct = validateNumberRange(payload?.descuentoPct ?? 0, 'Descuento (%)', {
    min: 0,
    max: 100,
    field: 'descuentoPct',
  });

  if (await db.get('SELECT id FROM metodos_pago WHERE lower(codigo) = ?', [codigo])) {
    throw new ValidationError('Ya existe un método de pago con ese código.', 409, 'codigo');
  }
  if (await db.get('SELECT id FROM metodos_pago WHERE lower(nombre) = ?', [nombre.toLowerCase()])) {
    throw new ValidationError('Ya existe un método de pago con ese nombre.', 409, 'nombre');
  }

  const info = await db.run(
    'INSERT INTO metodos_pago (codigo, nombre, descripcion, descuento_pct, activo) VALUES (?, ?, ?, ?, TRUE)',
    [codigo, nombre, descripcion, descuentoPct],
  );

  return (await listPaymentMethods(db, { id: Number(info.lastInsertRowid) }))[0];
}

export async function updatePaymentMethod(db, methodId, payload) {
  const id = validateNumberRange(methodId, 'ID de método de pago', { min: 1, integer: true });
  const existing = await db.get('SELECT * FROM metodos_pago WHERE id = ?', [id]);
  if (!existing) throw new ValidationError('Método de pago no encontrado.', 404);

  const nombre = requireString(payload?.nombre, 'Nombre del método de pago', { min: 2, max: 120, field: 'nombre' });
  const descripcion = optionalString(payload?.descripcion, 'Descripción', { max: 300 }) || '';
  const descuentoPct = validateNumberRange(payload?.descuentoPct ?? 0, 'Descuento (%)', {
    min: 0,
    max: 100,
    field: 'descuentoPct',
  });

  if (await db.get('SELECT id FROM metodos_pago WHERE lower(nombre) = ? AND id != ?', [nombre.toLowerCase(), id])) {
    throw new ValidationError('Ya existe otro método de pago con ese nombre.', 409, 'nombre');
  }

  await db.run(
    "UPDATE metodos_pago SET nombre = ?, descripcion = ?, descuento_pct = ?, updated_at = datetime('now') WHERE id = ?",
    [nombre, descripcion, descuentoPct, id],
  );

  return (await listPaymentMethods(db, { id }))[0];
}

export async function togglePaymentMethodActive(db, methodId, active) {
  const id = validateNumberRange(methodId, 'ID de método de pago', { min: 1, integer: true });
  const existing = await db.get('SELECT id FROM metodos_pago WHERE id = ?', [id]);
  if (!existing) throw new ValidationError('Método de pago no encontrado.', 404);

  await setMasterRowActive(db, 'metodos_pago', id, active);
  return (await listPaymentMethods(db, { id }))[0];
}

// ============================================================================
// Estados de Pedido
// ============================================================================

export async function listOrderStatuses(db, { onlyActive = false, id = null } = {}) {
  const where = [];
  const params = [];
  if (onlyActive) where.push('activo = TRUE AND deleted_at IS NULL');
  if (id !== null) {
    where.push('id = ?');
    params.push(id);
  }
  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.all(
    `SELECT id, codigo, nombre, color, orden, es_final, activo, deleted_at
     FROM estados_pedido
     ${clause}
     ORDER BY orden ASC, id ASC`,
    params,
  );
  return rows.map((r) => ({
    id: r.id,
    codigo: r.codigo,
    nombre: r.nombre,
    color: r.color,
    orden: r.orden,
    esFinal: Boolean(r.es_final),
    activo: Boolean(r.activo) && !r.deleted_at,
    deletedAt: r.deleted_at,
  }));
}

export async function createOrderStatus(db, payload) {
  const codigo = validateCodeFormat(payload?.codigo, 'Código del estado', 'codigo');
  const nombre = requireString(payload?.nombre, 'Nombre del estado', { min: 2, max: 120, field: 'nombre' });
  const color = validateHexColor(payload?.color || '#4F5567', 'Color', 'color');
  const orden = validateNumberRange(payload?.orden ?? 10, 'Orden', { min: 0, max: 999, integer: true, field: 'orden' });
  const esFinal = Boolean(payload?.esFinal);

  if (await db.get('SELECT id FROM estados_pedido WHERE lower(codigo) = ?', [codigo])) {
    throw new ValidationError('Ya existe un estado con ese código.', 409, 'codigo');
  }
  if (await db.get('SELECT id FROM estados_pedido WHERE lower(nombre) = ?', [nombre.toLowerCase()])) {
    throw new ValidationError('Ya existe un estado con ese nombre.', 409, 'nombre');
  }

  const info = await db.run(
    'INSERT INTO estados_pedido (codigo, nombre, color, orden, es_final, activo) VALUES (?, ?, ?, ?, ?, TRUE)',
    [codigo, nombre, color, orden, esFinal],
  );

  return (await listOrderStatuses(db, { id: Number(info.lastInsertRowid) }))[0];
}

export async function updateOrderStatus(db, statusId, payload) {
  const id = validateNumberRange(statusId, 'ID de estado', { min: 1, integer: true });
  const existing = await db.get('SELECT * FROM estados_pedido WHERE id = ?', [id]);
  if (!existing) throw new ValidationError('Estado de pedido no encontrado.', 404);

  const nombre = requireString(payload?.nombre, 'Nombre del estado', { min: 2, max: 120, field: 'nombre' });
  const color = validateHexColor(payload?.color || existing.color, 'Color', 'color');
  const orden = validateNumberRange(payload?.orden ?? existing.orden, 'Orden', { min: 0, max: 999, integer: true });
  const esFinal = payload?.esFinal === undefined ? Boolean(existing.es_final) : Boolean(payload.esFinal);

  if (await db.get('SELECT id FROM estados_pedido WHERE lower(nombre) = ? AND id != ?', [nombre.toLowerCase(), id])) {
    throw new ValidationError('Ya existe otro estado con ese nombre.', 409, 'nombre');
  }

  await db.run(
    "UPDATE estados_pedido SET nombre = ?, color = ?, orden = ?, es_final = ?, updated_at = datetime('now') WHERE id = ?",
    [nombre, color, orden, esFinal, id],
  );

  return (await listOrderStatuses(db, { id }))[0];
}

export async function toggleOrderStatusActive(db, statusId, active) {
  const id = validateNumberRange(statusId, 'ID de estado', { min: 1, integer: true });
  const existing = await db.get('SELECT id, codigo FROM estados_pedido WHERE id = ?', [id]);
  if (!existing) throw new ValidationError('Estado de pedido no encontrado.', 404);

  if (!active && (existing.codigo === 'pendiente' || existing.codigo === 'revertido')) {
    throw new ValidationError(
      'Los estados base "Pendiente" y "Revertido" son requeridos por el sistema transaccional.',
      409,
    );
  }

  await setMasterRowActive(db, 'estados_pedido', id, active);
  return (await listOrderStatuses(db, { id }))[0];
}
