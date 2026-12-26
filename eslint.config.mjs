import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import boundaries from "eslint-plugin-boundaries";
import functionalPlugin from "eslint-plugin-functional";
import importPlugin from "eslint-plugin-import";
import jsxA11y from "eslint-plugin-jsx-a11y";
import promisePlugin from "eslint-plugin-promise";
import reactHooks from "eslint-plugin-react-hooks";
import { reactRefresh } from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

const baseRestrictedSyntax = [
  {
    "selector": "Literal[value=/(?:^|\\s|:)(?:bg|text|border|fill|stroke|ring|shadow)-\\[.*#[0-9a-fA-F]+.*\\]/]",
    "message": "FAIL LOUDLY: Arbitrary hex code classes are strictly banned. Use centralized EVE NeoCom tokens (e.g., bg-zinc-950)."
  },
  {
    "selector": "TemplateElement[value.raw=/(?:^|\\s|:)(?:bg|text|border|fill|stroke|ring|shadow)-\\[.*#[0-9a-fA-F]+.*\\]/]",
    "message": "FAIL LOUDLY: Arbitrary hex code classes are strictly banned in template strings. Use centralized EVE NeoCom tokens."
  },
  {
    "selector": "Literal[value=/(?:^|\\s|:)(?:bg|text|border|fill|stroke|ring)-(?:white|black)(?:\\/[0-9.\\[\\]%]+)?(?=\\s|$)/]",
    "message": "FAIL LOUDLY: Generic white/black utilities are BANNED. Use appropriate EVE NeoCom tokens like bg-zinc-950."
  },
  {
    "selector": "TemplateElement[value.raw=/(?:^|\\s|:)(?:bg|text|border|fill|stroke|ring)-(?:white|black)(?:\\/[0-9.\\[\\]%]+)?(?=\\s|$)/]",
    "message": "FAIL LOUDLY: Generic white/black utilities are BANNED in template strings. Use appropriate EVE NeoCom tokens."
  },
  {
    "selector": "Literal[value=/(?:^|\\s|:)(?:bg|text|border|from|via|to|fill|stroke|ring)-(?:slate|gray|neutral|stone|indigo|purple)-(?:\\d{2,3})(?:\\/[^\\s]+)?(?=\\s|$)/]",
    "message": "FAIL LOUDLY: Generic 'AI-slop' colors are BANNED. Use EVE NeoCom theme tokens (e.g., bg-zinc-950, glowing amber/cyan accents)."
  },
  {
    "selector": "TemplateElement[value.raw=/(?:^|\\s|:)(?:bg|text|border|from|via|to|fill|stroke|ring)-(?:slate|gray|neutral|stone|indigo|purple)-(?:\\d{2,3})(?:\\/[^\\s]+)?(?=\\s|$)/]",
    "message": "FAIL LOUDLY: Generic 'AI-slop' colors are BANNED in template strings. Use EVE NeoCom theme tokens."
  },
  {
    "selector": "CallExpression[callee.name='useContext']",
    "message": "FAIL LOUDLY: useContext is banned in React 19. Use the new 'use()' API instead."
  },
  {
    "selector": "Literal[value=/(?:^|\\s|:)(?:rounded(?:-(?:md|lg|xl|2xl|3xl|full|\\[[^\\]]+\\]))?|shadow-(?:sm|md|lg|xl|2xl|inner))(?=\\s|$)/]",
    "message": "FAIL LOUDLY: Generic rounding and soft shadows are BANNED. Use rounded-none (0px) for shells or rounded-sm (2px) for controls."
  },
  {
    "selector": "TemplateElement[value.raw=/(?:^|\\s|:)(?:rounded(?:-(?:md|lg|xl|2xl|3xl|full|\\[[^\\]]+\\]))?|shadow-(?:sm|md|lg|xl|2xl|inner))(?=\\s|$)/]",
    "message": "FAIL LOUDLY: Generic rounding and soft shadows are BANNED in template strings. Use rounded-none (0px) or rounded-sm (2px)."
  },
  {
    "selector": "ImportSpecifier[imported.name='forwardRef']",
    "message": "FAIL LOUDLY: forwardRef is deprecated in React 19. Pass 'ref' as a standard prop."
  },
  {
    "selector": "AssignmentExpression[left.property.name='defaultProps']",
    "message": "FAIL LOUDLY: defaultProps is deprecated in React 19. Use ES6 default parameters."
  },
  {
    "selector": "Literal[value=/(?:^|\\s|:)(?:bg-gradient|from-|via-|to-)/]",
    "message": "FAIL LOUDLY: Gradients are strictly managed. Use pure solid colors or specific EVE-approved gradients only."
  },
  {
    "selector": "TemplateElement[value.raw=/(?:^|\\s|:)(?:bg-gradient|from-|via-|to-)/]",
    "message": "FAIL LOUDLY: Gradients are strictly managed in template strings. Use pure solid colors or specific EVE-approved gradients only."
  },
  {
    "selector": "TSAnyKeyword",
    "message": "FAIL LOUDLY: 'any' type is strictly banned. Use 'unknown' or define a precise interface."
  },
  {
    "selector": "TSAsExpression:not(:has(TSTypeReference > Identifier[name='const']))",
    "message": "FAIL LOUDLY: 'as' type casting is BANNED (except 'as const'). Rely on type inference or Zod validation."
  },
  {
    "selector": "CallExpression[callee.object.name='console'][callee.property.name='error']",
    "message": "FAIL LOUDLY: console.error is banned. Use the centralized structured logger (e.g., logger.error) instead."
  },
  {
    "selector": "CatchClause > BlockStatement:not(:has(ThrowStatement)):not(:has(CallExpression[callee.object.name='logger']))",
    "message": "FAIL LOUDLY: Catch blocks MUST NOT swallow errors silently. You must explicitly log (logger.error) or re-throw."
  },
  {
    "selector": "ExpressionStatement > Literal[value='use server'], Directive > Literal[value='use server']",
    "message": "FAIL LOUDLY: 'use server' is strictly banned. Server Actions and backend features are not allowed."
  },
  {
    "selector": "MemberExpression[object.name='process'][property.name='env']",
    "message": "FAIL LOUDLY: process.env is banned in src/. Read import.meta.env.NEXT_PUBLIC_* (or Vite MODE/DEV/PROD) instead."
  },
  {
    "selector": "MemberExpression[object.type='MemberExpression'][object.object.type='MetaProperty'][object.property.name='env'][computed=false][property.name!=/^(?:NEXT_PUBLIC_.+|MODE|DEV|PROD|SSR|BASE_URL)$/]",
    "message": "FAIL LOUDLY: Accessing non-NEXT_PUBLIC_ environment variables on import.meta.env is banned. EVE SSO tokens must be stored client-side."
  },
  {
    "selector": "MemberExpression[object.type='MemberExpression'][object.object.type='MetaProperty'][object.property.name='env'][computed=true][property.type='Literal'][property.value!=/^(?:NEXT_PUBLIC_.+|MODE|DEV|PROD|SSR|BASE_URL)$/], MemberExpression[object.type='MemberExpression'][object.object.type='MetaProperty'][object.property.name='env'][computed=true][property.type!='Literal']",
    "message": "FAIL LOUDLY: Dynamic or non-NEXT_PUBLIC_ import.meta.env access is banned. EVE SSO tokens must be stored client-side."
  }
];

const syncParseRule = {
  "selector": "CallExpression[callee.property.name='parse']",
  "message": "FAIL LOUDLY: Synchronous .parse() is banned. Use .safeParse() or .parseAsync() to prevent unhandled exceptions."
};

const zodSyncParseRule = {
  "selector": "CallExpression[callee.property.name='parse'][callee.object.name!='JSON'][callee.object.name!='Date']",
  "message": "FAIL LOUDLY: Synchronous Zod .parse() is banned. Use .safeParse() or .parseAsync() to prevent unhandled exceptions."
};

const pureUtilRestrictedSyntax = [
  {
    "selector": "CallExpression[callee.object.name='Math'][callee.property.name='random']",
    "message": "FAIL LOUDLY: Math.random is banned in pure utility functions."
  },
  {
    "selector": "CallExpression[callee.object.name='Date'][callee.property.name='now']",
    "message": "FAIL LOUDLY: Date.now is banned in pure utility functions. Pass time as a parameter."
  },
  {
    "selector": "NewExpression[callee.name='Date'][arguments.length=0]",
    "message": "FAIL LOUDLY: new Date() is banned in pure utility functions. Pass time as a parameter."
  }
];

const srcConsoleRestrictedSyntax = [
  {
    "selector": "CallExpression[callee.object.name='console'][callee.property.name=/^(?:warn|log|info)$/]",
    "message": "FAIL LOUDLY: Raw console.warn/log/info is banned in src/. Use the centralized structured logger (e.g., logger.warn/info/devWarn) instead."
  }
];

const baseRestrictedGlobals = [
  {
    "name": "fetch",
    "message": "FAIL LOUDLY: Raw fetch() is banned. Use the centralized resilient HTTP client wrapper."
  }
];

const bannedBackendImports = [
  { "name": "next", "message": "FAIL LOUDLY: Next.js is removed; use Vite + React SPA primitives." },
  { "name": "next/navigation", "message": "FAIL LOUDLY: Next.js navigation is removed; use @/lib/navigation." },
  { "name": "next/link", "message": "FAIL LOUDLY: Next.js link is removed; use @/lib/navigation." },
  { "name": "next/server", "message": "FAIL LOUDLY: Server features are banned." },
  { "name": "next/headers", "message": "FAIL LOUDLY: Server features are banned." },
  { "name": "next/cache", "message": "FAIL LOUDLY: Server features are banned." },
  { "name": "fs", "message": "FAIL LOUDLY: Node.js backend features are banned." },
  { "name": "child_process", "message": "FAIL LOUDLY: Node.js backend features are banned." },
  { "name": "crypto", "message": "FAIL LOUDLY: Node.js backend features are banned." }
];

const eslintConfig = defineConfig([
  js.configs.recommended,
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  reactRefresh.configs.vite({
    allowConstantExport: true,
    allowExportNames: ["metadata", "buildIndicators"],
  }),
  globalIgnores([
    "dist/**",
    "coverage/**",
    "build/**",
    "*.config.mjs",
    "*.config.ts",
  ]),
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.worker,
      },
    },
    plugins: {
      "boundaries": boundaries,
      "import": importPlugin,
      "jsx-a11y": jsxA11y,
      "promise": promisePlugin,
      "functional": functionalPlugin,
    },
    settings: {
      "boundaries/elements": [
        { "type": "app", "pattern": ["src/routes/**/*", "src/App.tsx", "src/main.tsx"] },
        { "type": "ui", "pattern": "src/components/**/*" },
        { "type": "logic", "pattern": "src/lib/**/*" }
      ]
    },
    rules: {
      "jsx-a11y/alt-text": "error",
      "jsx-a11y/aria-props": "error",
      "jsx-a11y/aria-proptypes": "error",
      "jsx-a11y/aria-unsupported-elements": "error",
      "jsx-a11y/role-has-required-aria-props": "error",
      "jsx-a11y/role-supports-aria-props": "error",
      "jsx-a11y/label-has-associated-control": "error",
      "jsx-a11y/click-events-have-key-events": "error",
      "jsx-a11y/no-static-element-interactions": "error",
      "jsx-a11y/interactive-supports-focus": "error",
      "jsx-a11y/heading-has-content": "error",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          "argsIgnorePattern": "^_",
          "varsIgnorePattern": "^_"
        }
      ],
      "no-restricted-syntax": [
        "error",
        ...baseRestrictedSyntax,
        syncParseRule
      ],
      "max-lines": ["warn", { "max": 200, "skipBlankLines": true, "skipComments": true }],
      "no-magic-numbers": ["error", { "ignore": [0, 1, -1] }],
      "no-empty": ["error", { "allowEmptyCatch": false }],
      "promise/catch-or-return": "error",
      "promise/no-return-wrap": "error",
      "no-restricted-globals": [
        "error",
        ...baseRestrictedGlobals
      ],
      "no-restricted-imports": [
        "error",
        {
          "paths": bannedBackendImports
        }
      ],
      "import/no-cycle": "error",
      "boundaries/dependencies": [
        "error",
        {
          "default": "disallow",
          "message": "${file.type} is not allowed to import ${dependency.type}",
          "rules": [
            {
              "from": { "type": "app" },
              "allow": { "to": { "type": ["app", "ui", "logic"] } }
            },
            {
              "from": { "type": "ui" },
              "allow": { "to": { "type": ["ui", "logic"] } }
            },
            {
              "from": { "type": "logic" },
              "allow": { "to": { "type": "logic" } }
            }
          ]
        }
      ]
    }
  },
  {
    files: [
      "src/routes/**/*.{ts,tsx}",
      "src/App.tsx",
      "src/main.tsx",
      "src/components/**/*.{ts,tsx}",
      "src/store/**/*.ts",
      "src/hooks/**/*.ts"
    ],
    rules: {
      "no-restricted-globals": [
        "error",
        ...baseRestrictedGlobals,
        {
          "name": "localStorage",
          "message": "FAIL LOUDLY: Direct access to localStorage is banned in UI, hooks, and pure stores. Route it through persistence services."
        },
        {
          "name": "sessionStorage",
          "message": "FAIL LOUDLY: Direct access to sessionStorage is banned in UI, hooks, and pure stores. Route it through persistence services."
        }
      ],
      "no-restricted-properties": [
        "error",
        {
          "object": "window",
          "property": "location",
          "message": "FAIL LOUDLY: window.location access is banned in UI, hooks, and pure stores. Delegate to services or router."
        },
        {
          "object": "window",
          "property": "localStorage",
          "message": "FAIL LOUDLY: window.localStorage access is banned in UI, hooks, and pure stores. Route it through persistence services."
        },
        {
          "object": "window",
          "property": "sessionStorage",
          "message": "FAIL LOUDLY: window.sessionStorage access is banned in UI, hooks, and pure stores. Route it through persistence services."
        },
        {
          "object": "globalThis",
          "property": "location",
          "message": "FAIL LOUDLY: globalThis.location access is banned in UI, hooks, and pure stores. Delegate to services or router."
        },
        {
          "object": "globalThis",
          "property": "localStorage",
          "message": "FAIL LOUDLY: globalThis.localStorage access is banned in UI, hooks, and pure stores. Route it through persistence services."
        },
        {
          "object": "globalThis",
          "property": "sessionStorage",
          "message": "FAIL LOUDLY: globalThis.sessionStorage access is banned in UI, hooks, and pure stores. Route it through persistence services."
        }
      ],
      "no-restricted-imports": [
        "error",
        {
          "paths": [
            {
              "name": "idb-keyval",
              "message": "FAIL LOUDLY: Direct idb-keyval imports are BANNED here. Encapsulate inside dedicated repositories (e.g., AuthRepository)."
            },
            ...bannedBackendImports
          ]
        }
      ]
    }
  },
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...baseRestrictedSyntax,
        syncParseRule,
        ...srcConsoleRestrictedSyntax
      ]
    }
  },
  {
    files: ["tests/**/*.ts", "tests/**/*.tsx", "src/**/*.test.ts", "src/**/*.test.tsx", "scripts/**/*.ts", "scripts/**/*.mjs"],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      "max-lines": "off",
      "no-magic-numbers": "off",
      "no-restricted-syntax": "off",
      "no-restricted-globals": "off",
      "no-restricted-imports": "off",
      "react-refresh/only-export-components": "off"
    }
  },
  {
    files: ["src/utils/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...baseRestrictedSyntax,
        zodSyncParseRule,
        ...pureUtilRestrictedSyntax,
        ...srcConsoleRestrictedSyntax
      ]
    }
  },
  {
    files: ["src/utils/mockFleet/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...baseRestrictedSyntax,
        ...pureUtilRestrictedSyntax,
        ...srcConsoleRestrictedSyntax
      ]
    }
  },
  {
    files: ["src/schemas/**/*.ts"],
    rules: {
      "functional/immutable-data": "error"
    }
  }
]);

export default eslintConfig;
