---
name: new-component
description: Create a new React component in the renderer that follows Study Hub conventions (folder per feature, Tailwind, typed props, a colocated test for any logic). Use when adding a UI component or pane.
argument-hint: <feature>/<ComponentName> e.g. pdf/HighlightList
---

# New component

Create the component `$ARGUMENTS` in `src/renderer/src/features/`.

1. **Place it by feature.** `pdf/HighlightList` → `src/renderer/src/features/pdf/HighlightList.tsx`. Create the folder if it doesn't exist.
2. **Shape:**
   - A named export, `export function ComponentName(props: ComponentNameProps): React.JSX.Element`
   - A `ComponentNameProps` interface directly above the component. If there are no props, leave out both the interface and the parameter (lint rejects unused ones)
   - Tailwind classes only (no CSS files), with `dark:` variants for colours
3. **Keep logic out of JSX.** Put non-trivial logic (sorting, maths, parsing) in a plain function in `ComponentName.logic.ts`, and add `ComponentName.logic.test.ts` with Vitest.
4. **Data access** goes through `window.api` (the preload bridge). Never import Electron or Node modules in the renderer.
5. **Finish** by running `npm test` and then say where the component should be mounted. Don't wire it into `App.tsx` unless asked.
