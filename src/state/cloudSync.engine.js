// @ts-check
/**
 * @fileoverview Engine #352: Cloud-First Firestore Sync Engine (AiAppFactory Standard)
 *
 * Implementación de referencia de la Regla #23 (Zero Local-Only Data Trap):
 * Sincronización bidireccional Offline-First entre caché local (localStorage / memoria) y
 * Cloud Firestore mediante adaptador inyectado (`getAll`, `create`, `delete`).
 * Garantiza fusión indexada por ID (Map), respeto estricto de tombstones/soft-delete,
 * auto-migración sin pérdida de registros locales reales y schemaVersion automático.
 *
 * Origen: Insight (v1.4.21–v1.4.22 cloudSync.service.js).
 */

export class CloudFirstFirestoreSyncEngine {
  /**
   * Genera un ID de documento determinista y saneado para colecciones compartidas por dominio.
   * @param {string} uid
   * @param {string} domain
   * @param {string} recordId
   * @returns {string}
   */
  static buildDomainDocId(uid, domain, recordId) {
    const safeUid = String(uid || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeDomain = String(domain || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeId = String(recordId || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${safeUid}_${safeDomain}_${safeId}`;
  }

  /**
   * Sincroniza una colección dedicada filtrada por propietario (`ownerField`),
   * fusionando por ID y subiendo automáticamente registros locales reales pendientes.
   *
   * @param {{
   *   adapter: { getAll: Function, create: Function, delete?: Function },
   *   uid: string | null,
   *   collectionName: string,
   *   ownerField?: string,
   *   localItems?: Array<Record<string, any>>,
   *   tombstones?: Set<string>,
   *   isDemoFn?: (item: Record<string, any>) => boolean,
   *   schemaVersion?: number
   * }} params
   * @returns {Promise<{ items: Array<Record<string, any>>, uploadedCount: number, source: 'cloud' | 'local_fallback' }>}
   */
  static async syncDedicatedCollection({
    adapter,
    uid,
    collectionName,
    ownerField = 'ownerId',
    localItems = [],
    tombstones = new Set(),
    isDemoFn = (item) => Boolean(item?.isDemo),
    schemaVersion = 1
  }) {
    const safeLocal = Array.isArray(localItems) ? localItems : [];
    if (!uid || !adapter || typeof adapter.getAll !== 'function') {
      return { items: safeLocal, uploadedCount: 0, source: 'local_fallback' };
    }

    try {
      const remoteDocs = await adapter.getAll(collectionName, {
        filters: [[ownerField, '==', uid]]
      });
      const remoteList = Array.isArray(remoteDocs) ? remoteDocs : [];
      const mergedMap = new Map();

      for (const item of remoteList) {
        if (item?.id && !tombstones.has(item.id) && !item.deletedAt) {
          mergedMap.set(item.id, item);
        }
      }

      const pendingUpload = [];
      for (const local of safeLocal) {
        if (!local?.id || tombstones.has(local.id) || local.deletedAt) continue;
        if (!mergedMap.has(local.id)) {
          const normalized = {
            ...local,
            [ownerField]: uid,
            schemaVersion: local.schemaVersion || schemaVersion
          };
          mergedMap.set(local.id, normalized);
          if (!isDemoFn(local)) {
            pendingUpload.push(normalized);
          }
        }
      }

      let uploadedCount = 0;
      if (pendingUpload.length > 0 && typeof adapter.create === 'function') {
        const results = await Promise.all(
          pendingUpload.map((item) =>
            adapter.create(collectionName, item, item.id)
              .then(() => true)
              .catch(() => false)
          )
        );
        uploadedCount = results.filter(Boolean).length;
      }

      return {
        items: Array.from(mergedMap.values()),
        uploadedCount,
        source: 'cloud'
      };
    } catch {
      return { items: safeLocal, uploadedCount: 0, source: 'local_fallback' };
    }
  }

  /**
   * Crea o actualiza un registro en la nube inyectando propietario, schemaVersion y updatedAt.
   * @param {{
   *   adapter: { create: Function },
   *   uid: string | null,
   *   collectionName: string,
   *   ownerField?: string,
   *   item: Record<string, any>,
   *   schemaVersion?: number
   * }} params
   * @returns {Promise<{ synced: boolean, payload?: Record<string, any> }>}
   */
  static async upsertDedicated({
    adapter,
    uid,
    collectionName,
    ownerField = 'ownerId',
    item,
    schemaVersion = 1
  }) {
    if (!uid || !adapter || typeof adapter.create !== 'function' || !item?.id) {
      return { synced: false };
    }

    const payload = {
      ...item,
      [ownerField]: uid,
      schemaVersion: item.schemaVersion || schemaVersion,
      updatedAt: item.updatedAt || new Date().toISOString()
    };

    try {
      await adapter.create(collectionName, payload, item.id);
      return { synced: true, payload };
    } catch {
      return { synced: false, payload };
    }
  }

  /**
   * Ejecuta borrado lógico (soft-delete) o físico según soporte del adaptador.
   * @param {{
   *   adapter: { delete?: Function, create?: Function },
   *   uid: string | null,
   *   collectionName: string,
   *   id: string,
   *   softDelete?: boolean
   * }} params
   * @returns {Promise<{ deleted: boolean, mode: 'soft' | 'hard' | 'skipped' }>}
   */
  static async deleteDedicated({ adapter, uid, collectionName, id, softDelete = false }) {
    if (!uid || !adapter || !id) {
      return { deleted: false, mode: 'skipped' };
    }

    try {
      if (softDelete && typeof adapter.create === 'function') {
        await adapter.create(collectionName, { id, deletedAt: new Date().toISOString() }, id);
        return { deleted: true, mode: 'soft' };
      }
      if (typeof adapter.delete === 'function') {
        await adapter.delete(collectionName, id);
        return { deleted: true, mode: 'hard' };
      }
      return { deleted: false, mode: 'skipped' };
    } catch {
      return { deleted: false, mode: 'skipped' };
    }
  }

  /**
   * Sincroniza registros de un subdominio específico dentro de una colección compartida.
   * @param {{
   *   adapter: { getAll: Function, create: Function },
   *   uid: string | null,
   *   sharedCollection?: string,
   *   domain: string,
   *   ownerField?: string,
   *   localItems?: Array<Record<string, any>>,
   *   tombstones?: Set<string>
   * }} params
   */
  static async syncDomainRecords({
    adapter,
    uid,
    sharedCollection = 'domain_records',
    domain,
    ownerField = 'ownerId',
    localItems = [],
    tombstones = new Set()
  }) {
    const safeLocal = Array.isArray(localItems) ? localItems : [];
    if (!uid || !adapter || typeof adapter.getAll !== 'function') {
      return { items: safeLocal, uploadedCount: 0, source: 'local_fallback' };
    }

    try {
      const remoteDocs = await adapter.getAll(sharedCollection, {
        filters: [
          [ownerField, '==', uid],
          ['domain', '==', domain]
        ]
      });
      const remoteList = Array.isArray(remoteDocs) ? remoteDocs : [];
      const mergedMap = new Map();

      for (const doc of remoteList) {
        const recordId = doc?.recordId || doc?.id;
        if (recordId && !tombstones.has(recordId) && !doc.deletedAt) {
          mergedMap.set(recordId, { ...doc, id: recordId });
        }
      }

      const pending = [];
      for (const local of safeLocal) {
        if (!local?.id || tombstones.has(local.id) || local.deletedAt) continue;
        if (!mergedMap.has(local.id)) {
          const docId = this.buildDomainDocId(uid, domain, local.id);
          const payload = {
            ...local,
            id: docId,
            recordId: local.id,
            domain,
            [ownerField]: uid,
            schemaVersion: local.schemaVersion || 1
          };
          mergedMap.set(local.id, { ...local, [ownerField]: uid });
          if (!local.isDemo) {
            pending.push({ docId, payload });
          }
        }
      }

      let uploadedCount = 0;
      if (pending.length > 0 && typeof adapter.create === 'function') {
        const res = await Promise.all(
          pending.map(({ docId, payload }) =>
            adapter.create(sharedCollection, payload, docId)
              .then(() => true)
              .catch(() => false)
          )
        );
        uploadedCount = res.filter(Boolean).length;
      }

      return {
        items: Array.from(mergedMap.values()),
        uploadedCount,
        source: 'cloud'
      };
    } catch {
      return { items: safeLocal, uploadedCount: 0, source: 'local_fallback' };
    }
  }
}
