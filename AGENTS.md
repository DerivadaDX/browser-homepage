# Project Coding Instructions

## Debugging-first code structure

Write new and modified code so each meaningful value can be inspected directly in a debugger. Prefer explicit,
descriptively named intermediate variables over terse or nested expressions, even when both forms behave identically.

### Mandatory rules

- Store every non-trivial expression in a descriptively named variable before using it.
- Expose each meaningful intermediate transformation as its own variable instead of nesting transformations.
- Name source paths, destination paths, loaded contents, generated strings, and operation results separately.
- Separate value derivation from side effects such as filesystem writes, DOM mutations, and collection updates.
- Store every computed or transformed value returned by a function in a descriptively named variable immediately before
  returning it.
- Return self-evident literal values directly when their complete value is visible at the return site, including constant
  strings, numbers, booleans, `null`, and empty array or object literals.
- Only a bare `return;` used for control flow may appear without a preceding result variable.
- Prefer debugger visibility and inspectable state over fewer lines of code.
- Apply these rules to code being created or modified. Do not refactor unrelated code solely to enforce them.

### Preferred

```js
const componentScriptPath = path.join(projectRoot, component.script);
const componentScriptOutputPath = path.join(componentOutputDirectory, scriptFileName);

fs.copyFileSync(componentScriptPath, componentScriptOutputPath);

const replacedHtml = html.replace(slot, content);
return replacedHtml;
```

### Discouraged

```js
fs.copyFileSync(path.join(projectRoot, component.script), path.join(componentOutputDirectory, scriptFileName));

return html.replace(slot, content);
```

## Procedure-first script structure

Organize new and modified executable scripts around a clearly named entry-point function, such as `main()` or `build()`.
The entry-point body should read as an ordered description of the procedure the script performs.

### Mandatory rules

- Keep top-level executable code limited to invoking or registering the entry-point function.
- Express each procedural step as a descriptively named function call in execution order.
- Extract each coherent operation into a focused function with one clear responsibility.
- Store the result of each procedural step in a descriptive variable when a later step consumes it.
- Keep intermediate results visible and inspectable instead of hiding transformations inside nested calls.
- Separate orchestration in the entry point from the implementation details inside operation functions.
- Avoid trivial wrappers that only rename a single obvious operation without clarifying the procedure.
- Apply this structure to every new or modified script in any supported language where functions are available.
- Do not refactor unrelated scripts solely to enforce this convention.

### Preferred

```js
build();

function build() {
  const buildPaths = resolveBuildPaths();
  const sourceHtml = loadSourceHtml(buildPaths.sourceIndexPath);

  prepareOutputDirectory(buildPaths.outputDirectory);

  const generatedHtml = generateHtml(sourceHtml, buildPaths);

  copyStaticAssets(buildPaths);
  writeGeneratedHtml(buildPaths.outputIndexPath, generatedHtml);
}
```

### Discouraged

```js
const projectRoot = path.resolve(__dirname, '..');
const sourceHtml = fs.readFileSync(path.join(projectRoot, 'src', 'index.html'), 'utf8');

fs.rmSync(path.join(projectRoot, 'dist'), { recursive: true, force: true });
fs.mkdirSync(path.join(projectRoot, 'dist'), { recursive: true });

const generatedHtml = sourceHtml.replace('<app-main-component></app-main-component>', loadHomeMarkup(projectRoot));

fs.writeFileSync(path.join(projectRoot, 'dist', 'index.html'), generatedHtml);
```
