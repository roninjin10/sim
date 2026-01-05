/**
 * Environment utilities for Tevm SimLinks.
 */

/**
 * Check if mock mode is enabled.
 * Set PUBLIC_SIMLINKS_MOCK=1 to enable deterministic test fixtures.
 */
export function isMockMode(): boolean {
  return import.meta.env.PUBLIC_SIMLINKS_MOCK === '1';
}
