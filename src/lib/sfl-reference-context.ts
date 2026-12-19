import { createContext } from 'react';

// Only the SFL reference workspace uses compact boost controls.
// Standalone tools retain their existing defaults.
export const CompactReference = createContext(false);
