/// <reference types="astro/client" />

// GLSL shader sources are imported as strings with Vite's `?raw` suffix,
// e.g. `import frag from './shader.frag.glsl?raw'`.
declare module '*.glsl?raw' {
  const source: string;
  export default source;
}
