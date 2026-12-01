# WayhunterAdmin

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.1.5.

## Development server

Use Node.js 24 LTS at version 24.15.0 or later in the 24.x line. Install dependencies from the lockfile with `npm ci`.

To start a local development server, run:

```bash
npm start
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

For Admin sign-in, start the local backend on `https://localhost:5446`, then run:

```bash
npm start -- --host localhost --port 4200 --ssl --proxy-config proxy.local.json
```

Open `https://localhost:4200/login` and use an authorized development Admin account. Admin sessions require HTTPS and the browser sends Admin API requests to the same origin. Deployed builds need HTTPS and same-origin routing to the backend for `/api` and `/health`.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For browser navigation and chart checks, start the development preview on port 4201:

```bash
npm start -- --port 4201
```

Run `tests/admin-navigation.browser.js` with Playwright. It exercises the development preview. Use the HTTPS setup above with a running backend to verify the signed-in Admin workspace.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
