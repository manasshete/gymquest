import parser from '@typescript-eslint/parser'
import hooks from 'eslint-plugin-react-hooks'
export default [{files:['**/*.{ts,tsx}'],languageOptions:{parser,parserOptions:{ecmaVersion:'latest',sourceType:'module',ecmaFeatures:{jsx:true}}},plugins:{'react-hooks':hooks},rules:{'no-dupe-keys':'error','no-unreachable':'error','no-unsafe-finally':'error','no-debugger':'error','no-duplicate-imports':'off','react-hooks/rules-of-hooks':'error'}}]
