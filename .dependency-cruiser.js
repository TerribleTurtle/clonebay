/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'This dependency is part of a circular relationship. You might want to revise your solution.',
      from: {},
      to: { circular: true }
    },
    {
      name: 'app-cannot-import-low-level-layers',
      comment: 'SPA shell and routes should delegate to services and hooks rather than importing auth, repositories, or workers directly.',
      severity: 'error',
      from: { path: '^src/(routes|App\\.tsx$|main\\.tsx$)' },
      to: { path: '^src/(auth|repositories|workers)' }
    },
    {
      name: 'ui-cannot-import-app',
      comment: 'UI components should not import from the SPA shell or routes layer.',
      severity: 'error',
      from: { path: '^src/components/ui' },
      to: { path: '^src/(routes|App\\.tsx$|main\\.tsx$)' }
    },
    {
      name: 'ui-cannot-import-auth',
      comment: 'UI components are dumb and should not import auth logic directly.',
      severity: 'error',
      from: { path: '^src/components/ui' },
      to: { path: '^src/auth' }
    },
    {
      name: 'ui-cannot-import-runtime-layers',
      comment: 'Presentational UI components should not import services, repositories, or workers.',
      severity: 'error',
      from: { path: '^src/components/ui' },
      to: { path: '^src/(services|repositories|workers)' }
    },
    {
      name: 'ui-cannot-import-store',
      comment: 'Presentational UI components should receive state via props (only legacy ThresholdsTab/VisibilityTab may read store).',
      severity: 'error',
      from: {
        path: '^src/components/ui',
        pathNot: '^src/components/ui/(ThresholdsTab|VisibilityTab)\\.tsx$'
      },
      to: { path: '^src/store' }
    },
    {
      name: 'components-cannot-import-app-or-io-layers',
      comment: 'Components should not import SPA routes, auth internals, repositories, or workers directly.',
      severity: 'error',
      from: { path: '^src/components' },
      to: { path: '^src/(routes|App\\.tsx$|main\\.tsx$|auth|repositories|workers)' }
    },
    {
      name: 'hooks-cannot-import-ui-or-workers-or-repositories',
      comment: 'Hooks bridge UI and services/store and must not import SPA routes, components, repositories, or workers directly.',
      severity: 'error',
      from: { path: '^src/hooks' },
      to: { path: '^src/(routes|App\\.tsx$|main\\.tsx$|components|repositories|workers)' }
    },
    {
      name: 'store-must-remain-pure',
      comment: 'Zustand stores must stay pure state containers without importing UI, services, workers, repositories, auth, or runtime config.',
      severity: 'error',
      from: { path: '^src/store' },
      to: { path: '^src/(routes|App\\.tsx$|main\\.tsx$|components|hooks|services|workers|repositories|auth|config|errors|lib)' }
    },
    {
      name: 'store-cannot-import-utils',
      comment: 'Zustand stores must not import utils (only useLogStore may import utils/logger for redaction).',
      severity: 'error',
      from: {
        path: '^src/store',
        pathNot: '^src/store/useLogStore\\.ts$'
      },
      to: { path: '^src/utils' }
    },
    {
      name: 'log-store-only-imports-logger-from-utils',
      comment: 'useLogStore may only import utils/logger.ts from utils/.',
      severity: 'error',
      from: { path: '^src/store/useLogStore\\.ts$' },
      to: {
        path: '^src/utils',
        pathNot: '^src/utils/logger\\.ts$'
      }
    },
    {
      name: 'services-cannot-import-ui-layers',
      comment: 'Services must not depend on routes/, App.tsx, main.tsx, components/, or hooks/.',
      severity: 'error',
      from: { path: '^src/services' },
      to: { path: '^src/(routes|App\\.tsx$|main\\.tsx$|components|hooks)' }
    },
    {
      name: 'services-cannot-import-workers',
      comment: 'Only WorkerService may bridge services/ to workers/WorkerManager.',
      severity: 'error',
      from: {
        path: '^src/services',
        pathNot: '^src/services/WorkerService\\.ts$'
      },
      to: { path: '^src/workers' }
    },
    {
      name: 'worker-service-only-imports-worker-manager',
      comment: 'WorkerService may only import workers/WorkerManager.ts from workers/.',
      severity: 'error',
      from: { path: '^src/services/WorkerService\\.ts$' },
      to: {
        path: '^src/workers',
        pathNot: '^src/workers/WorkerManager\\.ts$'
      }
    },
    {
      name: 'workers-cannot-import-ui-layers',
      comment: 'Web Workers run off the main thread and must not import routes/, App.tsx, main.tsx, components/, or hooks/.',
      severity: 'error',
      from: { path: '^src/workers' },
      to: { path: '^src/(routes|App\\.tsx$|main\\.tsx$|components|hooks)' }
    },
    {
      name: 'workers-cannot-import-store',
      comment: 'Workers must not access Zustand stores (only pollingLoop may import shared slice types).',
      severity: 'error',
      from: {
        path: '^src/workers',
        pathNot: '^src/workers/pollingLoop\\.ts$'
      },
      to: { path: '^src/store' }
    },
    {
      name: 'polling-loop-only-imports-slice-types-from-store',
      comment: 'pollingLoop may only import store/slices/types.ts from store/.',
      severity: 'error',
      from: { path: '^src/workers/pollingLoop\\.ts$' },
      to: {
        path: '^src/store',
        pathNot: '^src/store/slices/types\\.ts$'
      }
    },
    {
      name: 'repositories-cannot-import-upper-layers',
      comment: 'Repositories handle persistence only and must not import routes, components, hooks, services, store, or workers.',
      severity: 'error',
      from: { path: '^src/repositories' },
      to: { path: '^src/(routes|App\\.tsx$|main\\.tsx$|components|hooks|services|store|workers)' }
    },
    {
      name: 'auth-cannot-import-upper-layers',
      comment: 'Auth primitives must not import routes, components, hooks, services, store, workers, or repositories.',
      severity: 'error',
      from: { path: '^src/auth' },
      to: { path: '^src/(routes|App\\.tsx$|main\\.tsx$|components|hooks|services|store|workers|repositories)' }
    },
    {
      name: 'schemas-must-be-leaf',
      comment: 'Zod schema modules are leaf contracts and must only import from src/schemas/.',
      severity: 'error',
      from: { path: '^src/schemas' },
      to: { path: '^src/(?!schemas/)' }
    },
    {
      name: 'errors-must-be-leaf',
      comment: 'Error classes are leaf modules and must not import other src/ layers.',
      severity: 'error',
      from: { path: '^src/errors' },
      to: { path: '^src/(?!errors/)' }
    },
    {
      name: 'utils-cannot-import-ui-or-io-layers',
      comment: 'Utilities must not import routes, components, hooks, workers, repositories, or auth.',
      severity: 'error',
      from: { path: '^src/utils' },
      to: { path: '^src/(routes|App\\.tsx$|main\\.tsx$|components|hooks|workers|repositories|auth)' }
    },
    {
      name: 'utils-cannot-import-store',
      comment: 'Utilities must not import store (only thresholds/structures.ts may import store/slices/types.ts).',
      severity: 'error',
      from: {
        path: '^src/utils',
        pathNot: '^src/utils/thresholds/structures\\.ts$'
      },
      to: { path: '^src/store' }
    },
    {
      name: 'structure-thresholds-only-imports-slice-types-from-store',
      comment: 'thresholds/structures.ts may only import store/slices/types.ts from store/.',
      severity: 'error',
      from: { path: '^src/utils/thresholds/structures\\.ts$' },
      to: {
        path: '^src/store',
        pathNot: '^src/store/slices/types\\.ts$'
      }
    },
    {
      name: 'utils-cannot-import-services',
      comment: 'Utilities must not import services (only utils/metrics/ may import IEsiService or NameCacheService).',
      severity: 'error',
      from: {
        path: '^src/utils',
        pathNot: '^src/utils/metrics/'
      },
      to: { path: '^src/services' }
    },
    {
      name: 'metrics-utils-only-import-allowed-services',
      comment: 'utils/metrics/ may only import NameCacheService.ts or esi/IEsiService.ts from services/.',
      severity: 'error',
      from: { path: '^src/utils/metrics/' },
      to: {
        path: '^src/services',
        pathNot: '^src/services/(NameCacheService|esi/IEsiService)\\.ts$'
      }
    }
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' }
  }
};
