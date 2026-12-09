import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

const g4Patterns = [
  {
    group: ['@prisma/client', '@prisma/client/*', '**/repositories/*', '**/repositories/**'],
    message: 'G4: api/src/http/ nao pode importar @prisma/client nem api/src/repositories/',
  },
]

const g5ImportPatterns = [
  {
    group: ['process', 'node:process'],
    message: 'G5: import de process/node:process permitido apenas em api/src/config/',
  },
]

const g6Patterns = [
  {
    group: ['express', 'express/*', 'multer', 'multer/*', '**/http', '**/http/*', '**/http/**'],
    message: 'G6: api/src/services/ nao pode importar express, multer nem api/src/http/',
  },
]

const g7Patterns = [
  {
    group: ['openai', 'openai/*'],
    message: 'G7: openai permitido apenas em api/src/integrations/',
  },
]

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/.runtime/**', 'kit-gates/**', 'blackbox/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['api/src/**/*.{ts,tsx,mts,cts,js,jsx}', 'api/prisma/**/*.{ts,tsx,mts,cts,js,jsx}', 'api/test/**/*.{ts,tsx,mts,cts,js,jsx}'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    },
  },
  {
    files: ['api/src/**/*.{ts,tsx,mts,cts,js,jsx}'],
    ignores: ['api/src/config/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'process', property: 'env', message: 'G5: process.env permitido apenas em api/src/config/' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='process'][property.value='env']",
          message: "G5: process['env'] permitido apenas em api/src/config/",
        },
        {
          selector: "MemberExpression[object.property.name='process'][property.name='env']",
          message: 'G5: globalThis.process.env permitido apenas em api/src/config/',
        },
        {
          selector: "MemberExpression[object.property.name='process'][property.value='env']",
          message: "G5: globalThis.process['env'] permitido apenas em api/src/config/",
        },
        {
          selector: "MemberExpression[object.name='globalThis'][property.value='process']",
          message: "G5: globalThis['process'] permitido apenas em api/src/config/",
        },
        {
          selector: "MemberExpression[object.name='global'][property.value='process']",
          message: "G5: global['process'] permitido apenas em api/src/config/",
        },
        {
          selector: "VariableDeclarator[init.name='process']",
          message: 'G5: referencia/desestruturacao de process permitida apenas em api/src/config/',
        },
        {
          selector: "VariableDeclarator[init.expression.name='process']",
          message: 'G5: referencia a process permitida apenas em api/src/config/',
        },
        {
          selector: "VariableDeclarator[init.property.name='process']",
          message: 'G5: referencia a globalThis.process permitida apenas em api/src/config/',
        },
        {
          selector: "VariableDeclarator[init.property.value='process']",
          message: "G5: referencia a globalThis['process'] permitida apenas em api/src/config/",
        },
        {
          selector: "VariableDeclarator[init.name='globalThis'] ObjectPattern > Property[key.name='process']",
          message: 'G5: desestruturacao de process em globalThis permitida apenas em api/src/config/',
        },
        {
          selector: "AssignmentExpression[right.name='process']",
          message: 'G5: atribuicao de process permitida apenas em api/src/config/',
        },
        {
          selector: "AssignmentPattern[right.name='process']",
          message: 'G5: parametro default process permitido apenas em api/src/config/',
        },
        {
          selector: "CallExpression[callee.name='require'][arguments.0.value=/^(node:)?process$/]",
          message: 'G5: require(process) permitido apenas em api/src/config/',
        },
        {
          selector: "ImportExpression[source.value=/^(node:)?process$/]",
          message: 'G5: import(process) permitido apenas em api/src/config/',
        },
      ],
    },
  },
  {
    files: ['api/src/**/*.{ts,tsx,mts,cts,js,jsx}'],
    ignores: ['api/src/config/**', 'api/src/integrations/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [...g5ImportPatterns, ...g7Patterns] }],
    },
  },
  {
    files: ['api/prisma/**/*.{ts,tsx,mts,cts,js,jsx}', 'api/test/**/*.{ts,tsx,mts,cts,js,jsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: g7Patterns }],
    },
  },
  {
    files: ['api/src/config/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: g7Patterns }],
    },
  },
  {
    files: ['api/src/integrations/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: g5ImportPatterns }],
    },
  },
  {
    files: ['api/src/http/**/*.{ts,tsx,mts,cts,js,jsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [...g4Patterns, ...g5ImportPatterns, ...g7Patterns] }],
    },
  },
  {
    files: ['api/src/services/**/*.{ts,tsx,mts,cts,js,jsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [...g6Patterns, ...g5ImportPatterns, ...g7Patterns] }],
    },
  },
  {
    files: ['web/src/**/*.{ts,tsx,mts,cts,js,jsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      'no-restricted-imports': ['error', { patterns: g7Patterns }],
    },
  },
  {
    files: ['web/src/**/*.{ts,tsx,mts,cts,js,jsx}'],
    ignores: ['web/src/config/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
          message: 'G5: import.meta.env permitido apenas em web/src/config/',
        },
        {
          selector: "MemberExpression[object.type='MetaProperty'][property.value='env']",
          message: "G5: import.meta['env'] permitido apenas em web/src/config/",
        },
        {
          selector: "VariableDeclarator[init.type='MetaProperty']",
          message: 'G5: referencia a import.meta permitida apenas em web/src/config/',
        },
        {
          selector: "VariableDeclarator[init.expression.type='MetaProperty']",
          message: 'G5: referencia a import.meta permitida apenas em web/src/config/',
        },
        {
          selector: "AssignmentExpression[right.type='MetaProperty']",
          message: 'G5: atribuicao de import.meta permitida apenas em web/src/config/',
        },
      ],
    },
  },
)
