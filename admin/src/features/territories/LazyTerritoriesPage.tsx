import { lazy } from 'react';

export const LazyTerritoriesPage = lazy(() =>
  import('./TerritoriesPage').then((module) => ({
    default: module.TerritoriesPage,
  }))
);
