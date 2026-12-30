#!/usr/bin/env node
// Zero-dependency Node.js HTTP server for Docker & self-hosted deployments.

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomToken } from '../../server-core/src/crypto.mjs';
import {
  checkOfflineMembersAndAlert,
  createApp,
  pruneStaleRecords,
  syncServerPricingCache,
} from '../../server-core/src/index.mjs';
import { ensureSchemaVersioned } from '../../server-core/src/schema.mjs';
import { createSqliteAdapter } from './db-sqlite.mjs';
import { createFleetApp } from './fleet/app.mjs';
import { createCarPool } from './fleet/pool.mjs';
import { createFleetRegistry } from './fleet/registry.mjs';
import { createNodeHttpServer } from './http-adapter.mjs';

function buildSharedClose({ server, onBeforeClose, onAfterClose, installSignalHandlers }) {
  let closingPromise = null;
  let onSignal = null;

  const close = () => {
    if (closingPromise) return closingPromise;
    closingPromise = new Promise((done) => {
      if (onSignal) {
        process.off('SIGINT', onSignal);
        process.off('SIGTERM', onSignal);
        onSignal = null;
      }
      try {
        onBeforeClose?.();
      } catch {
      }
      server.closeIdleConnections?.();
      const forceTimer = setTimeout(() => {
        server.closeAllConnections?.();
      }, 5_000);
      forceTimer.unref?.();
      server.close(() => {
        clearTimeout(forceTimer);
        try {
          onAfterClose?.();
        } catch {
        }
        done();
      });
    });
    return closingPromise;
  };

  if (installSignalHandlers) {
    onSignal = async () => {
      await close();
      process.exit(0);
    };
    process.on('SIGINT', onSignal);
    process.on('SIGTERM', onSignal);
  }

  return close;
}

export function startNodeServer({
  port = Number(process.env.PORT || 8787),
  host = process.env.HOST || '0.0.0.0',
  dbPath = process.env.DB_PATH || resolve(process.cwd(), 'data', 'agy-family.db'),
  adminKey = String(process.env.AGY_FAMILY_ADMIN_KEY || '').trim(),
  publicBaseUrl = String(process.env.PUBLIC_BASE_URL || '').trim(),
  trustProxy = process.env.TRUST_PROXY || '',
  envDefaults = {},
  disableBackgroundJobs = dbPath === ':memory:',
  installSignalHandlers = false,
} = {}) {
  const effectiveAdminKey = adminKey || randomToken('adm');
  const generatedAdminKey = !adminKey;

  const db = createSqliteAdapter(dbPath);
  const mergedDefaults = {
    ...(process.env.BOARD_TITLE ? { boardTitle: process.env.BOARD_TITLE } : {}),
    ...(process.env.BOARD_VIEW_KEY ? { boardViewKey: process.env.BOARD_VIEW_KEY } : {}),
    ...(process.env.DEFAULT_DAILY_CAP_USD ? { defaultDailyCapUsd: Number(process.env.DEFAULT_DAILY_CAP_USD) } : {}),
    ...(process.env.DEFAULT_WEEKLY_CAP_USD ? { defaultWeeklyCapUsd: Number(process.env.DEFAULT_WEEKLY_CAP_USD) } : {}),
    ...(process.env.DEFAULT_CYCLE_CAP_USD ? { defaultCycleCapUsd: Number(process.env.DEFAULT_CYCLE_CAP_USD) } : {}),
    ...(process.env.DEPLOY_HOOK_URL ? { deployHookUrl: String(process.env.DEPLOY_HOOK_URL).trim() } : {}),
    ...(process.env.DEPLOY_HOOK_TOKEN ? { deployHookToken: String(process.env.DEPLOY_HOOK_TOKEN).trim() } : {}),
    ...(['1', 'true', 'yes'].includes(String(process.env.DISABLE_UPDATE_CHECK || '').trim().toLowerCase())
      ? { disableUpdateCheck: true }
      : {}),
    ...envDefaults,
  };

  const app = createApp({
    db,
    adminKey: effectiveAdminKey,
    publicBaseUrl,
    envDefaults: mergedDefaults,
    runtime: 'node-sqlite',
    autoMigrate: true,
  });

  const server = createNodeHttpServer({ app, port, trustProxy });

  let startupTimer = null;
  let offlineCheckTimer = null;
  if (!disableBackgroundJobs) {
    startupTimer = setTimeout(async () => {
      try {
        await ensureSchemaVersioned(db);
        await syncServerPricingCache(db, { force: false });
        await pruneStaleRecords(db);
      } catch {
        // Ignore startup pricing/pruning errors cleanly.
      }
    }, 2_000);
    startupTimer.unref?.();

    offlineCheckTimer = setInterval(async () => {
      try {
        await ensureSchemaVersioned(db);
        await checkOfflineMembersAndAlert(db, { envDefaults: mergedDefaults });
        await syncServerPricingCache(db, { force: false });
        await pruneStaleRecords(db);
      } catch {
        // Ignore transient offline-check failures in background loop.
      }
    }, 6 * 60 * 60 * 1000);
    offlineCheckTimer.unref?.();
  }

  const close = buildSharedClose({
    server,
    installSignalHandlers,
    onBeforeClose: () => {
      if (startupTimer) {
        clearTimeout(startupTimer);
        startupTimer = null;
      }
      if (offlineCheckTimer) {
        clearInterval(offlineCheckTimer);
        offlineCheckTimer = null;
      }
    },
    onAfterClose: () => {
      db.close();
    },
  });

  return new Promise((resolveStart, rejectStart) => {
    server.once('error', rejectStart);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolveStart({
        server,
        db,
        port: actualPort,
        host,
        adminKey: effectiveAdminKey,
        generatedAdminKey,
        close,
      });
    });
  });
}

export async function startFleetServer({
  port = Number(process.env.PORT || 8787),
  host = process.env.HOST || '0.0.0.0',
  fleetDataDir =
    String(process.env.FLEET_DATA_DIR || '').trim() ||
    dirname(process.env.DB_PATH || resolve(process.cwd(), 'data', 'agy-family.db')),
  fleetAdminKey = String(process.env.AGY_FLEET_ADMIN_KEY || process.env.AGY_FAMILY_ADMIN_KEY || '').trim(),
  publicBaseUrl = String(process.env.PUBLIC_BASE_URL || '').trim(),
  guidePdfPath = String(process.env.SEATS_GUIDE_PDF_PATH || '').trim(),
  trustProxy = process.env.TRUST_PROXY || '',
  maxOpenCars = Number(process.env.FLEET_MAX_OPEN_CARS || 48),
  cacheSizeKb = Number(process.env.FLEET_CAR_CACHE_SIZE_KB || 4096),
  envDefaults = {},
  disableBackgroundJobs = fleetDataDir === ':memory:',
  installSignalHandlers = false,
  nowFn = () => Date.now(),
  fetchFn = globalThis.fetch,
  authRateLimit = undefined,
} = {}) {
  const effectiveFleetAdminKey = fleetAdminKey || randomToken('flt', 24);
  const generatedAdminKey = !fleetAdminKey;

  const safeDefaults = {
    ...(process.env.DEFAULT_DAILY_CAP_USD ? { defaultDailyCapUsd: Number(process.env.DEFAULT_DAILY_CAP_USD) } : {}),
    ...(process.env.DEFAULT_WEEKLY_CAP_USD ? { defaultWeeklyCapUsd: Number(process.env.DEFAULT_WEEKLY_CAP_USD) } : {}),
    ...(process.env.DEFAULT_CYCLE_CAP_USD ? { defaultCycleCapUsd: Number(process.env.DEFAULT_CYCLE_CAP_USD) } : {}),
    ...(['1', 'true', 'yes'].includes(String(process.env.DISABLE_UPDATE_CHECK || '').trim().toLowerCase())
      ? { disableUpdateCheck: true }
      : {}),
    ...envDefaults,
  };
  delete safeDefaults.deployHookUrl;
  delete safeDefaults.deployHookToken;

  const registry = createFleetRegistry({ fleetDataDir, cacheSizeKb: 4096 });
  await registry.init();

  const pool = createCarPool({
    fleetDataDir,
    publicBaseUrl,
    envDefaults: safeDefaults,
    maxOpen: maxOpenCars,
    cacheSizeKb,
    fetchFn,
    nowFn,
    authRateLimit,
    registry,
  });

  const app = createFleetApp({
    registry,
    pool,
    fleetAdminKey: effectiveFleetAdminKey,
    publicBaseUrl,
    fleetDataDir,
    guidePdfPath,
    envDefaults: safeDefaults,
    nowFn,
    ...(authRateLimit ? { authRateLimit } : {}),
  });

  const server = createNodeHttpServer({ app, port, trustProxy });

  let startupTimer = null;
  let maintenanceTimer = null;
  if (!disableBackgroundJobs) {
    const runPass = async () => {
      try {
        await registry.pruneExpired(nowFn());
        const activeCars = await registry.listCars({ includeDisabled: false });
        await pool.runMaintenance(activeCars, safeDefaults, { now: nowFn(), fetchFn });
      } catch {
      }
    };

    startupTimer = setTimeout(runPass, 5_000);
    startupTimer.unref?.();

    maintenanceTimer = setInterval(runPass, 6 * 60 * 60 * 1000);
    maintenanceTimer.unref?.();
  }

  const close = buildSharedClose({
    server,
    installSignalHandlers,
    onBeforeClose: () => {
      if (startupTimer) {
        clearTimeout(startupTimer);
        startupTimer = null;
      }
      if (maintenanceTimer) {
        clearInterval(maintenanceTimer);
        maintenanceTimer = null;
      }
    },
    onAfterClose: () => {
      pool.closeAll();
      registry.close();
    },
  });

  return new Promise((resolveStart, rejectStart) => {
    server.once('error', (err) => {
      pool.closeAll();
      registry.close();
      rejectStart(err);
    });
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolveStart({
        server,
        registry,
        pool,
        app,
        port: actualPort,
        host,
        fleetDataDir,
        fleetAdminKey: effectiveFleetAdminKey,
        generatedAdminKey,
        close,
      });
    });
  });
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const isFleetMode = ['1', 'true', 'yes'].includes(String(process.env.FLEET_MODE || '').trim().toLowerCase());
  if (isFleetMode) {
    startFleetServer({
      installSignalHandlers: true,
    })
      .then((inst) => {
        console.log(`agy-family fleet server listening on http://${inst.host}:${inst.port}`);
        console.log(`  Admin console: http://${inst.host}:${inst.port}/admin  |  Rider seats lobby: http://${inst.host}:${inst.port}/seats`);
        if (inst.generatedAdminKey) {
          console.log(
            `Generated temporary Fleet Admin Key (set AGY_FLEET_ADMIN_KEY in production): ${inst.fleetAdminKey}`,
          );
        }
      })
      .catch((err) => {
        console.error('Failed to start agy-family fleet server:', err);
        process.exit(1);
      });
  } else {
    startNodeServer({ installSignalHandlers: true })
      .then((inst) => {
        console.log(`agy-family server listening on http://${inst.host}:${inst.port}`);
        if (inst.generatedAdminKey) {
          console.log(`Generated temporary Admin Key (set AGY_FAMILY_ADMIN_KEY in production): ${inst.adminKey}`);
        }
      })
      .catch((err) => {
        console.error('Failed to start agy-family server:', err);
        process.exit(1);
      });
  }
}
