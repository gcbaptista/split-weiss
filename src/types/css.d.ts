// Next.js declares "*.module.css" but not plain "*.css", and TypeScript 6 (TS2882)
// requires side-effect imports such as `import "./globals.css"` to resolve to a module.
declare module "*.css";
