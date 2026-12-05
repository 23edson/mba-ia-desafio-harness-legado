import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/.runtime/**', 'kit-gates/**', 'blackbox/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['api/src/**/*.{ts,tsx}'],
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
    files: ['api/src/**/*.ts'],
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
          selector: "VariableDeclarator[init.name='process'] ObjectPattern > Property[key.name='env']",
          message: 'G5: desestruturacao de process.env permitida apenas em api/src/config/',
        },
      ],
    },
  },
  {
    files: ['api/src/http/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@prisma/client', '@prisma/client/*', '**/repositories/*', '**/repositories/**'],
              message: 'G4: api/src/http/ nao pode importar @prisma/client nem api/src/repositories/',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['api/src/services/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['express', 'express/*', 'multer', 'multer/*', '**/http/*', '**/http/**'],
              message: 'G6: api/src/services/ nao pode importar express, multer nem api/src/http/',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['api/src/**/*.ts', 'web/src/**/*.{ts,tsx}'],
    ignores: ['api/src/integrations/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['openai', 'openai/*'],
              message: 'G7: openai permitido apenas em api/src/integrations/',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['web/src/**/*.{ts,tsx}'],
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
    },
  },
  {
    files: ['web/src/**/*.{ts,tsx}'],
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
      ],
    },
  },
)
